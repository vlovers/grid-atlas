/** The pictures exactly as the pages of V2.1 frame them, for a look at a normal size.
 *
 * node scripts/media_factory/crops.mjs <folder with web copies> <out prefix> <cover|phone|portrait> <per sheet> <columns> <part folder>... [--ids file.json]
 * cover: 770 x 414 (first screen of the home page at 1440 px), phone: 390 x 244 (16:10), portrait: 3:4 card of a driver. The frame follows "focus" like object-position.
 */
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readLibrary } from './library.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const sharp = createRequire(createRequire(path.join(root, 'apps/web/package.json')).resolve('next'))('sharp');
const RATIO = { cover: 770 / 414, phone: 1.6, portrait: 3 / 4 };

/** The part of a w x h picture that object-fit: cover with object-position shows in a frame of the given ratio. */
export function frame(w, h, ratio, [x, y]) {
  const width = Math.min(w, Math.round(h * ratio)), height = Math.min(h, Math.round(w / ratio));
  return { left: Math.round((w - width) * x), top: Math.round((h - height) * y), width, height };
}

if (process.argv[1] === import.meta.filename) {
  const args = process.argv.slice(2), at = args.indexOf('--ids'), only = at >= 0 ? new Set(JSON.parse(readFileSync(args.splice(at, 2)[1], 'utf8'))) : null;
  const [web, prefix, kind, per, columns, ...folders] = args, { assets, entries } = readLibrary(folders);
  const proof = new Map(entries.map(e => [e.id, e])), cell = Math.floor(1840 / columns), high = Math.round(cell / RATIO[kind]);
  const wanted = assets.filter(a => only ? only.has(a.id) : kind === 'portrait' ? proof.get(a.id).roles[0] === 'portrait' : proof.get(a.id).cover?.top);
  const escape = t => t.replace(/[<&>]/g, c => `&#${c.charCodeAt(0)};`);
  let sheets = 0;
  for (let i = 0; i < wanted.length; i += Number(per)) {
    const batch = wanted.slice(i, i + Number(per)), parts = await Promise.all(batch.map(async (a, n) => {
      const file = path.join(web, `${a.id}.webp`), e = proof.get(a.id), left = n % columns * (cell + 8), top = Math.floor(n / columns) * (high + 28);
      if (!existsSync(file)) return [];
      const m = await sharp(file).metadata(), f = frame(m.width, m.height, RATIO[kind], e.focus ?? [.5, .5]);
      const label = `<svg width="${cell}" height="24"><text x="2" y="17" font-family="Helvetica" font-size="15" font-weight="700">${i + n} ${escape(a.id).slice(0, Math.floor(cell / 8.6))}</text></svg>`;
      return [{ input: await sharp(file).extract(f).resize(cell, high).jpeg().toBuffer(), left, top }, { input: Buffer.from(label), left, top: top + high }];
    }));
    await sharp({ create: { width: columns * (cell + 8), height: Math.ceil(batch.length / columns) * (high + 28), channels: 3, background: '#f6f4ee' } }).composite(parts.flat()).jpeg({ quality: 80 }).toFile(`${prefix}-${String(sheets).padStart(2, '0')}.jpg`);
    sheets += 1;
  }
  writeFileSync(`${prefix}.json`, JSON.stringify(wanted.map(a => a.id)));
  console.log(wanted.length, 'pictures,', sheets, 'sheets');
}
