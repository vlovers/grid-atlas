/** The local package for the team of the interface: every record of the library in the format of the site, with files under the addresses they will have.
 *  Candidates only. Nothing in it is approved, and the package stays outside git and outside the site.
 *
 * node scripts/media_factory/package.mjs <folder with web copies> <out folder> <checkout of the site> <f1db.zip>[,<f1db.zip>] <part folder>...
 */
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { frame } from './crops.mjs';
import { linkProblems, readArchive } from './identities.mjs';
import { readLibrary } from './library.mjs';
import { isPriority, placesOf, readSite, sequences, siteOrder } from './placement.mjs';
import { missingFacts, publicationPayload } from './publication.ts';

const RATIOS = { '3:4': 3 / 4, '4:3': 4 / 3, '16:10': 1.6, '770:414': 770 / 414 };
/** The best frame of each ratio as shares of the picture: left, top, width, height. */
export const crops = (w, h, focus) => Object.fromEntries(Object.entries(RATIOS).map(([name, r]) => { const f = frame(w, h, r, focus); return [name, [f.left / w, f.top / h, f.width / w, f.height / h].map(v => Math.round(v * 1e4) / 1e4)]; }));

export function describe(assets, evidence, list) {
  const seen = new Map();
  return assets.map(asset => {
    const e = evidence.get(asset.id), key = `${asset.subject.type}:${asset.subject.id}`, position = (seen.get(key) ?? 0) + 1;
    seen.set(key, position);
    return { id: asset.id, subject: asset.subject, position, places: placesOf(asset, list), file: publicationPayload(asset, e.web).delivery.local_path, thumbnail: `/thumbnails/${asset.id}.webp`, width: e.web.width, height: e.web.height, bytes: e.web.bytes, sha256: e.web.sha256,
      roles: e.roles, recommended_cover: Boolean(e.cover?.top), focus: e.focus, crops: crops(e.web.width, e.web.height, e.focus), links: e.links, picture: e.picture, evidence_level: e.evidence_level,
      open_checks: e.checks, tobacco: e.tobacco_names ?? null, priority: isPriority(e), missing_for_publication: missingFacts(asset, e.web) };
  });
}

if (process.argv[1] === import.meta.filename) {
  const [web, out, siteRoot, archives, ...folders] = process.argv.slice(2), { assets, entries, subjects } = readLibrary(folders), evidence = new Map(entries.map(e => [e.id, e]));
  const ordered = siteOrder(assets, evidence), git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
  const releases = archives.split(',').map(readArchive), wrong = ordered.flatMap(a => releases.flatMap(r => linkProblems(a, evidence.get(a.id), r).map(p => `${a.id}: ${p}`)));
  if (wrong.length) throw new Error(`${wrong.length} wrong links\n${wrong.slice(0, 20).join('\n')}`);
  // the parser of the site itself reads the registry, not a copy of its rules
  const { parseMediaRegistry } = await import(pathToFileURL(path.resolve(siteRoot, 'apps/web/src/components/media/registry.ts'))), today = new Date().toISOString().slice(0, 10);
  const registry = parseMediaRegistry({ schema_version: 2, lane: 'candidates', assets: ordered }, subjects, today, 'candidates');
  const { choose, champions, places } = await readSite(path.resolve(siteRoot), archives.split(',').at(-1)), complete = ordered.filter(a => !missingFacts(a, evidence.get(a.id).web).length), records = describe(ordered, evidence, sequences(complete, evidence, places, champions, choose)), marker = path.join(out, 'library.json');
  if (existsSync(out) && !existsSync(marker)) throw new Error(`${out} exists and is not a package`);
  rmSync(out, { recursive: true, force: true });
  for (const record of records) {
    const to = path.join(out, record.file), small = path.join(out, record.thumbnail), from = path.join(web, `${record.id}.webp`);
    for (const f of [to, small]) mkdirSync(path.dirname(f), { recursive: true });
    if (createHash('sha256').update(readFileSync(from)).digest('hex') !== record.sha256) throw new Error(`${record.id}: the web copy is not the one in the record`);
    copyFileSync(from, to, constants.COPYFILE_FICLONE);
    copyFileSync(path.join(web, 'small', `${record.id}.webp`), small, constants.COPYFILE_FICLONE);
  }
  const save = (name, value) => writeFileSync(path.join(out, name), `${JSON.stringify(value, null, 1)}\n`);
  save('registry.json', registry); save('identities.json', { subjects });
  save('library.json', { schema_version: 1, status: 'candidates only, not approved for publication', library_commit: git('rev-parse', 'HEAD'), library_has_uncommitted_changes: Boolean(git('status', '--porcelain', '--', 'docs/media/media-factory')),
    site_commit: git('-C', siteRoot, 'rev-parse', 'HEAD'), f1db: releases.map(r => r.release), frames: places.frames, records });
  // the format of the site has no field for the point that a crop must keep
  writeFileSync(path.join(out, 'focus.json'), `{\n${[...entries].sort((a, b) => a.id < b.id ? -1 : 1).map(v => `"${v.id}": ${JSON.stringify(v.focus)}`).join(',\n')}\n}\n`);
  copyFileSync(path.join(import.meta.dirname, '../../docs/media/media-factory/ui/README.md'), path.join(out, 'README.md'));
  console.log(records.length, 'records,', records.filter(r => r.priority).length, 'priority,', records.filter(r => r.missing_for_publication.length).length, 'incomplete, links checked in', releases.map(r => r.release).join(' and '));
}
