/** Put the sizes for screens next to the published photographs. Only for records that are already approved; the records themselves are not touched.
 *
 * node scripts/media_factory/sizes.mjs <folder made by pipeline.mjs> [--root <checkout>] [--write]
 */
import path from 'node:path';
import { addSizes } from './registry-files.mjs';

const args = process.argv.slice(2).filter(a => a !== '--write'), at = args.indexOf('--root'), write = process.argv.includes('--write');
const root = path.resolve(at >= 0 ? args.splice(at, 2)[1] : path.join(import.meta.dirname, '../..')), records = Object.values(addSizes({ root, files: path.resolve(args[0]), write }));
console.log(`${records.length} photographs, ${records.reduce((n, r) => n + r.files.length, 0)} files${write ? '' : '; nothing written'}`);
