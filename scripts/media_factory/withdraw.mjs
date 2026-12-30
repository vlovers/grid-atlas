/** Take photographs back from the public registry of a checkout. Prints the plan; writes only with --write.
 *
 * node scripts/media_factory/withdraw.mjs --by "Name" --reason "why" [--root <checkout>] [--write] <id>...
 */
import path from 'node:path';
import { parseArgs } from 'node:util';
import { withdraw } from './registry-files.mjs';

const { values: v, positionals: ids } = parseArgs({ allowPositionals: true, options: { by: { type: 'string' }, reason: { type: 'string' }, root: { type: 'string' }, write: { type: 'boolean' } } });
if (!ids.length) throw new Error('Name at least one id');
const { files } = withdraw({ root: path.resolve(v.root ?? path.join(import.meta.dirname, '../..')), ids, by: v.by, reason: v.reason, on: new Date().toISOString().slice(0, 10), write: v.write });
console.log(`${ids.length} withdrawn${v.write ? '' : ' (plan only, nothing written)'}\n${files.map(f => `remove from storage and caches too: ${f}`).join('\n')}`);
