/** Files of approved photographs: originals, sizes for screens, thumbnails, checksums and credits. Works on the file of decisions, never without it.
 *
 * node scripts/media_factory/pipeline.mjs <folder with web copies> <decisions.json> <f1db.zip> <out folder> <part folder>... [--cache <folder>] [--pace 70] [--limit n] [--check]
 *   out/originals/            files of the source, read only, never changed
 *   out/site/media/…          the signed copy, byte for byte what the reviewer saw; the only file the registry names
 *   out/sizes/<type>/<id>/    480 960 1440 1920 2560 px in AVIF and WebP and a thumbnail of 320 px; never larger than the original
 *   out/manifest.json, out/ATTRIBUTION.md
 * --check reads everything again and changes nothing. A stopped run continues where it stopped.
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { perceptual } from './dedupe.mjs';
import { linkProblems, readArchive } from './identities.mjs';
import { distance } from './images.mjs';
import { readLibrary } from './library.mjs';
import { siteOrder } from './placement.mjs';
import { approvedAssets } from './publication.ts';

const sharp = createRequire(createRequire(path.join(import.meta.dirname, '../../apps/web/package.json')).resolve('next'))('sharp');
export const WIDTHS = [480, 960, 1440, 1920, 2560], THUMBNAIL = 320;
const FORMATS = { avif: { quality: 55, effort: 4 }, webp: { quality: 80, effort: 5 } };
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const open = file => sharp(file, { limitInputPixels: 400e6 }).rotate();
const look = async file => perceptual(await open(file).greyscale().resize(32, 32, { fit: 'fill' }).raw().toBuffer());

/** Widths for one original. The largest is the original itself when it is smaller than the largest screen size. */
export const widths = width => { const fit = WIDTHS.filter(w => w <= width); return width < WIDTHS.at(-1) && !fit.includes(width) ? [...fit, width] : fit; };

/** The original must be the picture that was signed: the same proportions and the same look. */
export async function samePicture(original, copy) {
  const [a, b] = await Promise.all([original, copy].map(async f => ({ ...(await open(f).toBuffer({ resolveWithObject: true })).info, hash: await look(f) })));
  const skew = Math.abs(a.width / a.height / (b.width / b.height) - 1), far = distance(a.hash, b.hash);
  return { same: skew < 0.01 && far <= 8, skew, far, width: a.width, height: a.height };
}

export async function derive(original, folder) {
  const { data, info } = await open(original).toColourspace('srgb').png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true }), files = [];
  mkdirSync(folder, { recursive: true });
  for (const [name, width] of [...widths(info.width).map(w => [String(w), w]), ['thumbnail', Math.min(THUMBNAIL, info.width)]]) for (const [format, options] of Object.entries(FORMATS)) {
    // metadata of the camera and its owner is not carried over; the credit is in the manifest and on the page
    const made = await sharp(data, { limitInputPixels: 400e6 }).resize({ width, withoutEnlargement: true })[format](options).toBuffer({ resolveWithObject: true });
    if (Math.abs(made.info.width / made.info.height * info.height / info.width - 1) > 1 / made.info.height + 1 / made.info.width) throw new Error(`${folder}: proportions changed`);
    writeFileSync(path.join(folder, `${name}.${format}`), made.data);
    files.push({ name: `${name}.${format}`, kind: name === 'thumbnail' ? 'thumbnail' : 'size', type: `image/${format}`, width: made.info.width, height: made.info.height, bytes: made.data.length, sha256: sha256(made.data) });
  }
  return files;
}

export const recipe = sha256(JSON.stringify([WIDTHS, THUMBNAIL, FORMATS]));
/** Everything that is wrong in a finished folder: absent, changed or unknown files. */
export function audit(out, manifest) {
  const wrong = [], known = new Set(), read = (file, sum) => { known.add(file); const at = path.join(out, file); if (!existsSync(at)) wrong.push(`absent: ${file}`); else if (sha256(readFileSync(at)) !== sum) wrong.push(`changed: ${file}`); };
  for (const p of manifest.photographs) {
    read(`originals/${p.original.file}`, p.original.sha256); read(`site${p.signed.path}`, p.signed.sha256);
    for (const f of p.files) read(`${p.folder}/${f.name}`, f.sha256);
    for (const field of ['attribution', 'license', 'license_url', 'source_url']) if (!p.credit[field]) wrong.push(`${p.id}: no ${field}`);
  }
  for (const top of ['site', 'sizes']) if (existsSync(path.join(out, top))) for (const f of readdirSync(path.join(out, top), { recursive: true, withFileTypes: true })) {
    const file = path.relative(out, path.join(f.parentPath, f.name)).split(path.sep).join('/');
    if (f.isFile() && !known.has(file)) wrong.push(`unknown: ${file}`);
  }
  return wrong;
}

if (process.argv[1] === import.meta.filename) {
  const args = process.argv.slice(2), take = name => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; }, flag = name => { const i = args.indexOf(name); return i >= 0 && Boolean(args.splice(i, 1)); };
  const cache = take('--cache'), pace = take('--pace') ?? '70', limit = Number(take('--limit') ?? Infinity), check = flag('--check'), [web, file, archive, out, ...folders] = args, listed = path.join(out, 'manifest.json');
  const json = f => JSON.parse(readFileSync(f, 'utf8')), report = wrong => { console.log(wrong.length ? wrong.join('\n') : 'every file is in its place and unchanged'); process.exitCode = wrong.length ? 1 : 0; };
  if (check) report(audit(out, json(listed)));
  else {
    const { assets, entries } = readLibrary(folders), evidence = new Map(entries.map(e => [e.id, e])), decisions = json(file);
    const all = siteOrder(approvedAssets(assets, Object.fromEntries(entries.map(e => [e.id, e.web])), decisions, Object.fromEntries(entries.map(e => [e.id, e.checks]))), evidence), approved = all.slice(0, limit);
    const release = readArchive(archive), links = approved.flatMap(a => linkProblems(a, evidence.get(a.id), release).map(p => `${a.id}: ${p}`));
    if (links.length) throw new Error(links.join('\n'));
    const source = new Map(assets.map(a => [a.id, a])), jobs = approved.map(a => ({ id: a.id, page: a.file_page_url, sha1: /SHA-1 ([0-9a-f]{40})/.exec(a.source_revision)[1], mime: source.get(a.id).image.mime }));
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, 'jobs.json'), JSON.stringify(jobs, null, 1));
    execFileSync('python3', [path.join(import.meta.dirname, 'originals.py'), path.join(out, 'jobs.json'), path.join(out, 'originals'), '--pace', pace, ...(cache ? ['--cache', cache] : [])], { stdio: 'inherit' });
    const originals = json(path.join(out, 'originals/index.json')), problems = json(path.join(out, 'originals/problems.json')), old = new Map((existsSync(listed) ? json(listed).photographs : []).map(p => [p.id, p]));
    // what an earlier run finished stays, as long as the same record is still approved
    const ready = new Map(all.flatMap(a => old.get(a.id)?.signed.sha256 === a.content_sha256 ? [[a.id, old.get(a.id)]] : [])), store = () => writeFileSync(listed, `${JSON.stringify({ schema_version: 1, photographs: all.flatMap(a => ready.get(a.id) ?? []) }, null, 1)}\n`);
    for (const a of approved) {
      const original = originals[a.id], folder = `sizes/${a.subject.type}/${a.id}`, signed = path.join(web, `${a.id}.webp`), before = old.get(a.id);
      if (!original || problems[a.id]) continue;
      if (sha256(readFileSync(signed)) !== a.content_sha256) throw new Error(`${a.id}: the signed copy was changed`);
      const at = path.join(out, 'originals', original.file), done = before?.recipe === recipe && before.original.sha256 === original.sha256 && before.signed.sha256 === a.content_sha256 && before.files.every(f => existsSync(path.join(out, folder, f.name)) && sha256(readFileSync(path.join(out, folder, f.name))) === f.sha256);
      const same = done ? null : await samePicture(at, signed);
      if (same && !same.same) { problems[a.id] = `the original does not look like the signed copy (proportions ${same.skew.toFixed(3)}, distance ${same.far})`; continue; }
      const to = path.join(out, 'site', a.delivery.local_path);
      mkdirSync(path.dirname(to), { recursive: true }); copyFileSync(signed, to);
      if (!done) rmSync(path.join(out, folder), { recursive: true, force: true });
      ready.set(a.id, { id: a.id, subject: a.subject, links: evidence.get(a.id).links, folder, recipe, original: done ? before.original : { ...original, width: same.width, height: same.height }, signed: { path: a.delivery.local_path, sha256: a.content_sha256, width: a.image.width, height: a.image.height },
        files: done ? before.files : await derive(at, path.join(out, folder)), credit: { creator: a.creator, attribution: a.attribution, license: a.license.identifier, license_url: a.license.url, restrictions: a.license.restrictions, source_url: a.source_url, file_page_url: a.file_page_url, changes: 'Resized and saved in another format. No retouching, no crop.' },
        review: { reviewer: a.review.reviewer, reviewed_on: a.review.reviewed_on, payload_sha256: a.review.payload_sha256 } });
      store();
    }
    // sizes of photographs that are no longer approved go away; originals stay
    for (const p of old.values()) if (!ready.has(p.id)) { rmSync(path.join(out, p.folder), { recursive: true, force: true }); rmSync(path.join(out, 'site', p.signed.path), { force: true }); }
    store();
    const manifest = json(listed), { photographs } = manifest;
    writeFileSync(path.join(out, 'ATTRIBUTION.md'), `# Photographs\n\n${photographs.map(p => `- **${p.id}**: ${p.credit.attribution}. [${p.credit.license}](${p.credit.license_url}). [Source](${p.credit.source_url}). ${p.credit.changes}`).join('\n')}\n`);
    for (const [id, why] of Object.entries(problems)) console.log(`${id}: ${why}`);
    console.log(photographs.length, 'photographs ready of', all.length);
    report(audit(out, manifest));
  }
}
