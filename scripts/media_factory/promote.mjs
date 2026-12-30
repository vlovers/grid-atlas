/** Move pictures approved by a person into the public registry of a checkout. Prints the plan; writes only with --write.
 *
 * node scripts/media_factory/promote.mjs <folder with web copies> <decisions.json> <part folder>... [--root <checkout>] [--write]
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { readLibrary } from './library.mjs';
import { approvedAssets } from './publication.ts';
import { publish } from './registry-files.mjs';

const args = process.argv.slice(2).filter(a => a !== '--write'), at = args.indexOf('--root'), write = process.argv.includes('--write');
const root = path.resolve(at >= 0 ? args.splice(at, 2)[1] : path.join(import.meta.dirname, '../..')), [web, file, ...folders] = args;
const { assets, entries, subjects } = readLibrary(folders), evidence = new Map(entries.map(e => [e.id, e])), decisions = JSON.parse(readFileSync(file, 'utf8'));
const approved = approvedAssets(assets, Object.fromEntries(entries.map(v => [v.id, v.web])), decisions, Object.fromEntries(entries.map(v => [v.id, v.checks])));
const publication = publish({ root, web, approved, evidence, subjects, asOf: decisions.reviewed_on, write });
console.log(`${approved.length} approved by ${decisions.reviewer}, ${Object.keys(decisions.decisions).length - approved.length} rejected; ${publication.assets.length} records in the registry${write ? '' : '; nothing written'}`);
