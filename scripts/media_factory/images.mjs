/** Picture work of the media factory, on local files only: fingerprints, duplicates and contact sheets.
 *
 * node scripts/media_factory/images.mjs hash <folder> <out.json>
 * node scripts/media_factory/images.mjs sheet <items.json> <out.jpg> [columns] [cell]
 *   items: [{ file, title, lines?: string[] }]
 * node scripts/media_factory/images.mjs web <jobs.json> <folder>      jobs: [{ id, file, max? }]
 *   also writes <folder>/small/<id>.webp for the acceptance page; finished copies of the same source are kept
 * node scripts/media_factory/images.mjs png <file.tiff> <out.png>
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
// sharp arrives with Next.js, so the factory adds no dependency
const sharp = createRequire(createRequire(path.join(root, 'apps/web/package.json')).resolve('next'))('sharp');
const escape = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Difference hash, 64 bits: survives resizing, recompression and small tonal changes. */
export async function fingerprint(file) {
  const px = await sharp(file).rotate().greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  let bits = '';
  for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) bits += px[y * 9 + x] < px[y * 9 + x + 1] ? '1' : '0';
  return BigInt(`0b${bits}`).toString(16).padStart(16, '0');
}
export const distance = (a, b) => { let n = BigInt(`0x${a}`) ^ BigInt(`0x${b}`), c = 0; while (n) { c += Number(n & 1n); n >>= 1n; } return c; };

export async function measure(file) {
  const image = sharp(file).rotate();
  const { channels } = await image.clone().greyscale().stats();
  const { data, info } = await image.clone().resize(320, 320, { fit: 'inside' }).greyscale()
    .convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 }).raw().toBuffer({ resolveWithObject: true });
  // how colourful the picture is
  const small = await image.clone().resize(64, 64, { fit: 'fill' }).toColourspace('srgb').removeAlpha().raw().toBuffer();
  let spread = 0;
  for (let i = 0; i + 2 < small.length; i += 3) spread += Math.max(small[i], small[i + 1], small[i + 2]) - Math.min(small[i], small[i + 1], small[i + 2]);
  // the position of the best wide crop, in the terms of CSS background-position
  const meta = await image.clone().toBuffer({ resolveWithObject: true });
  const scale = Math.max(300 / meta.info.width, 136 / meta.info.height), room = [meta.info.width * scale - 300, meta.info.height * scale - 136];
  const crop = await sharp(meta.data).resize(300, 136, { fit: 'cover', position: sharp.strategy.attention }).toBuffer({ resolveWithObject: true });
  const focus = [crop.info.cropOffsetLeft, crop.info.cropOffsetTop].map((v, i) => room[i] < 2 ? 0.5 : Math.round(Math.min(1, Math.max(0, Math.abs(v ?? room[i] / 2) / room[i])) * 100) / 100);
  const mean = data.reduce((a, b) => a + b, 0) / data.length;
  const sharpness = data.reduce((a, b) => a + (b - mean) ** 2, 0) / data.length;
  return { hash: await fingerprint(file), contrast: Math.round(channels[0].stdev), sharpness: Math.round(sharpness), ratio: +(info.width / info.height).toFixed(2),
    width: meta.info.width, height: meta.info.height, colour: Math.round(spread / (64 * 64)), focus };
}

async function sheet(items, out, columns = 6, cell = 250) {
  const lines = Math.max(...items.map(i => (i.lines ?? []).length)), label = 20 + lines * 14, rows = Math.ceil(items.length / columns);
  const parts = await Promise.all(items.map(async (item, n) => {
    const left = (n % columns) * cell, top = Math.floor(n / columns) * (cell + label);
    const picture = await sharp(item.file).rotate().resize(cell - 8, cell - 8, { fit: 'contain', background: '#e9e6df' }).jpeg().toBuffer();
    const text = `<svg width="${cell}" height="${label}"><style>text{font-family:Helvetica,Arial,sans-serif;fill:#1a1a1a}</style><text x="4" y="13" font-size="12.5" font-weight="700">${escape(item.title)}</text>${
      (item.lines ?? []).map((l, k) => `<text x="4" y="${28 + k * 14}" font-size="11">${escape(l)}</text>`).join('')}</svg>`;
    return [{ input: picture, left: left + 4, top: top + 4 }, { input: Buffer.from(text), left, top: top + cell - 2 }];
  }));
  await sharp({ create: { width: columns * cell, height: rows * (cell + label), channels: 3, background: '#f7f5f0' } })
    .composite(parts.flat()).jpeg({ quality: 82 }).toFile(out);
}

if (process.argv[1] === import.meta.filename) {
  const [, , command, input, out, columns, cell] = process.argv;
  if (command === 'hash') {
    const files = (await readdir(input)).filter(f => /\.(jpe?g|png)$/.test(f)).sort(), result = {};
    for (let i = 0; i < files.length; i += 8)
      await Promise.all(files.slice(i, i + 8).map(async f => { try { result[f] = await measure(path.join(input, f)); } catch (error) { result[f] = { error: String(error.message) }; } }));
    await writeFile(out, JSON.stringify(result, null, 1));
    console.log(Object.keys(result).length, 'measured');
  } else if (command === 'sheet') {
    await sheet(JSON.parse(await readFile(input, 'utf8')), out, Number(columns) || 6, Number(cell) || 250);
  } else if (command === 'web') {
    await mkdir(path.join(out, 'small'), { recursive: true });
    const old = async name => { try { return JSON.parse(await readFile(path.join(out, name), 'utf8')); } catch { return {}; } };
    const index = await old('index.json'), sources = await old('sources.json');
    const all = JSON.parse(await readFile(input, 'utf8')), jobs = all.filter(({ id, file, max = 1600 }) => !index[id] || sources[id] !== `${file}@${max}`);
    for (let i = 0; i < jobs.length; i += 4)
      await Promise.all(jobs.slice(i, i + 4).map(async ({ id, file, max = 1600 }) => {
        // metadata of the camera and its owner is not carried over; credit lives in the registry
        const { data, info } = await sharp(file, { limitInputPixels: 400e6 }).rotate().resize(max, max, { fit: 'inside', withoutEnlargement: true })
          .toColourspace('srgb').webp({ quality: 80, effort: 5 }).toBuffer({ resolveWithObject: true });
        await writeFile(path.join(out, `${id}.webp`), data);
        await rm(path.join(out, 'small', `${id}.webp`), { force: true });
        sources[id] = `${file}@${max}`;
        index[id] = { sha256: createHash('sha256').update(data).digest('hex'), width: info.width, height: info.height, bytes: data.length };
      }));
    await writeFile(path.join(out, 'index.json'), JSON.stringify(index, null, 1));
    // earlier batches have no small copies yet
    const have = new Set(await readdir(path.join(out, 'small'))), need = Object.keys(index).filter(id => !have.has(`${id}.webp`));
    for (let i = 0; i < need.length; i += 8)
      await Promise.all(need.slice(i, i + 8).map(id => sharp(path.join(out, `${id}.webp`)).resize(640, 640, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 72 }).toFile(path.join(out, 'small', `${id}.webp`))));
    await writeFile(path.join(out, 'sources.json'), JSON.stringify(sources, null, 1));
    console.log(jobs.length, 'web copies,', all.length - jobs.length, 'kept');
  } else if (command === 'png') {
    await sharp(input).png({ compressionLevel: 6 }).toFile(out);
  } else throw new Error('usage: images.mjs hash|sheet|web|png …');
}
