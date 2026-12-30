/** Renew the crops, the links and the order of photographs that are already published. Rights, texts and files are not touched, so no approval is lost.
 *
 * node scripts/media_factory/present.mjs <part folder>... [--root <checkout>] [--write]
 */
import path from 'node:path';
import { readLibrary } from './library.mjs';
import { present } from './registry-files.mjs';

const args = process.argv.slice(2).filter(a => a !== '--write'), at = args.indexOf('--root'), write = process.argv.includes('--write');
const root = path.resolve(at >= 0 ? args.splice(at, 2)[1] : path.join(import.meta.dirname, '../..')), { entries } = readLibrary(args);
const { changed, moved } = present({ root, evidence: new Map(entries.map(e => [e.id, e])), write });
console.log(`${changed.length} photographs are shown in another way, order ${moved ? 'changed' : 'the same'}${write ? '' : '; nothing written'}\n${changed.slice(0, 20).join('\n')}`);
