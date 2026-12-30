/** Repeated pictures of the whole library: same bytes, same picture, a crop of another picture, neighbouring frames of one series.
 *
 * node scripts/media_factory/dedupe.mjs <folder with web copies> <out.json> <part folder>... [--extra items.json]
 *   items.json: [{ id, file, title?, creator?, keys?: string[] }] for pictures that are not in a part yet
 * The program only reports. What is really one picture is decided after both were looked at.
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { distance, fingerprint } from './images.mjs';
import { readLibrary } from './library.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const sharp = createRequire(createRequire(path.join(root, 'apps/web/package.json')).resolve('next'))('sharp');
const SIZE = 32, SMALL = 72;
const cosine = Array.from({ length: 8 }, (_, k) => Array.from({ length: SIZE }, (_, n) => Math.cos(Math.PI * (n + 0.5) * k / SIZE)));

/** Perceptual hash: signs of the 64 lowest frequencies of the picture. */
export function perceptual(pixels) {
  const rows = [], values = [];
  for (let y = 0; y < SIZE; y += 1) rows.push(cosine.map(c => c.reduce((sum, v, x) => sum + v * pixels[y * SIZE + x], 0)));
  for (let v = 0; v < 8; v += 1) for (let u = 0; u < 8; u += 1) values.push(rows.reduce((sum, row, y) => sum + row[u] * cosine[v][y], 0));
  const median = [...values.slice(1)].sort((a, b) => a - b)[31];
  return BigInt(`0b${values.map(v => v > median ? 1 : 0).join('')}`).toString(16).padStart(16, '0');
}

/** The best correlation of the whole of b with a part of a: near 1 when b is a crop of a. */
export function cropMatch(a, b, scales = [0.92, 0.8, 0.7, 0.6, 0.5, 0.42, 0.35], step = 12) {
  let best = { score: 0 };
  for (const scale of scales) {
    const longest = Math.round(Math.max(a.w, a.h) * scale), w = b.ratio >= 1 ? longest : Math.round(longest * b.ratio), h = b.ratio >= 1 ? Math.round(longest / b.ratio) : longest;
    if (w > a.w || h > a.h || Math.min(w, h) < 12) continue;
    // 12 x 12 samples are enough to notice a crop
    const sample = new Float32Array(step * step);
    let mean = 0;
    for (let y = 0; y < step; y += 1) for (let x = 0; x < step; x += 1) { const v = b.px[Math.floor((y + 0.5) * b.h / step) * b.w + Math.floor((x + 0.5) * b.w / step)]; sample[y * step + x] = v; mean += v; }
    mean /= step * step;
    let power = 0;
    for (let i = 0; i < sample.length; i += 1) { sample[i] -= mean; power += sample[i] ** 2; }
    for (let top = 0; top <= a.h - h; top += 1) for (let left = 0; left <= a.w - w; left += 1) {
      let sum = 0, squares = 0, product = 0;
      for (let y = 0; y < step; y += 1) {
        const row = (top + Math.floor((y + 0.5) * h / step)) * a.w + left;
        for (let x = 0; x < step; x += 1) { const v = a.px[row + Math.floor((x + 0.5) * w / step)]; sum += v; squares += v * v; product += v * sample[y * step + x]; }
      }
      const spread = squares - sum * sum / sample.length;
      if (spread > 1 && product > 0) { const score = product / Math.sqrt(spread * power); if (score > best.score) best = { score, scale, box: [left / a.w, top / a.h, w / a.w, h / a.h].map(v => Math.round(v * 1000) / 1000) }; }
    }
  }
  return { score: Math.round(best.score * 1000) / 1000, scale: best.scale, box: best.box };
}

const bare = title => decodeURIComponent(title).replaceAll('_', ' ').replace(/\.\w+$/, '').replace(/\(cropped[^)]*\)|\bcropped\b|\(\w*crop\w*[^)]*\)|\(retouched\)|\(bearb[^)]*\)|\(\d{8,}\)/gi, '').replace(/[\s\W_]+/g, ' ').trim().toLowerCase();
const series = title => bare(title).replace(/\b\d{1,3}\b/g, '').replace(/\s+/g, ' ').trim();

if (process.argv[1] === import.meta.filename) {
  const args = process.argv.slice(2), at = args.indexOf('--extra'), extra = at >= 0 ? JSON.parse(readFileSync(args.splice(at, 2)[1], 'utf8')) : [];
  const [web, out, ...folders] = args, { assets, entries } = readLibrary(folders), proof = new Map(entries.map(e => [e.id, e]));
  const small = id => { const p = path.join(web, 'small', `${id}.webp`); return existsSync(p) ? p : path.join(web, `${id}.webp`); };
  const items = [...assets.map(a => { const l = proof.get(a.id).links; return { id: a.id, file: small(a.id), title: a.file_page_url.split('File:').pop(), creator: a.creator, sha: a.source_revision.match(/SHA-1 (\w+)/)[1], keys: [...(l.drivers ?? []), ...(l.races ?? []).map(r => `race:${r}`)] }; }),
    ...extra.map(x => ({ keys: [], title: x.id, ...x, sha: createHash('sha1').update(readFileSync(x.file)).digest('hex') }))];
  for (let i = 0; i < items.length; i += 16) await Promise.all(items.slice(i, i + 16).map(async item => {
    const image = sharp(item.file).rotate().greyscale(), square = await image.clone().resize(SIZE, SIZE, { fit: 'fill' }).raw().toBuffer();
    const { data, info } = await image.clone().resize(SMALL, SMALL, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
    Object.assign(item, { sha256: createHash('sha256').update(readFileSync(item.file)).digest('hex'), dhash: await fingerprint(item.file), phash: perceptual(square), px: data, w: info.width, h: info.height, ratio: info.width / info.height, bare: bare(item.title), series: series(item.title) });
  }));
  const pairs = [], bits = items.map(i => [BigInt(`0x${i.dhash}`), BigInt(`0x${i.phash}`)]);
  const count = n => { let c = 0; while (n) { c += 1; n &= n - 1n; } return c; };
  for (let i = 0; i < items.length; i += 1) for (let j = i + 1; j < items.length; j += 1) {
    const a = items[i], b = items[j];
    // with --extra the finished library was compared before: only the new pictures are asked about
    if (extra.length && j < assets.length) continue;
    const d = count(bits[i][0] ^ bits[j][0]), p = count(bits[i][1] ^ bits[j][1]), related = a.keys.some(k => b.keys.includes(k)) || (a.creator && a.creator === b.creator && a.series === b.series);
    const same = a.sha === b.sha || a.sha256 === b.sha256, crop = !same && (related || a.bare === b.bare) ? [cropMatch(a, b), cropMatch(b, a)].sort((x, y) => y.score - x.score)[0] : null;
    const kind = same ? 'same bytes' : a.bare === b.bare && a.bare.length > 8 ? 'same title' : d <= 10 && p <= 14 ? 'same picture' : crop && crop.score >= 0.93 ? 'crop' : d <= 14 && p <= 18 ? 'similar' : crop?.score >= 0.84 ? 'possible crop' : a.series === b.series && a.series.length > 12 && a.creator === b.creator ? 'series' : null;
    if (kind || crop?.score >= 0.84) pairs.push({ kind: kind ?? 'possible crop', a: a.id, b: b.id, dhash: d, phash: p, crop: crop?.score ?? null });
  }
  writeFileSync(out, `${JSON.stringify({ checked: items.length, compared: items.length * (items.length - 1) / 2, pairs }, null, 1)}\n`);
  const totals = {};
  for (const { kind } of pairs) totals[kind] = (totals[kind] ?? 0) + 1;
  console.log(items.length, 'pictures', totals, distance(items[0].dhash, items[0].dhash) === 0 ? '' : 'hash error');
}
