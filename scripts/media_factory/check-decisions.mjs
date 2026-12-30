/** Is a file of decisions ready for the publication? Reads only. Names every decision that would be refused and why.
 *
 * node scripts/media_factory/check-decisions.mjs <decisions.json> <part folder>...
 */
import { readFileSync } from 'node:fs';
import { readLibrary } from './library.mjs';
import { approvedAssets } from './publication.ts';

export function check(decisions, assets, entries) {
  const web = Object.fromEntries(entries.map(e => [e.id, e.web])), checks = Object.fromEntries(entries.map(e => [e.id, e.checks])), refused = [];
  let approved = 0, rejected = 0;
  for (const [id, decision] of Object.entries(decisions.decisions ?? {})) {
    try { if (approvedAssets(assets, web, { ...decisions, decisions: { [id]: decision } }, checks).length) approved += 1; else rejected += 1; }
    catch (error) { refused.push(error.message.startsWith(id) ? error.message : `${id}: ${error.message}`); }
  }
  return { approved, rejected, refused };
}

if (process.argv[1] === import.meta.filename) {
  const [file, ...folders] = process.argv.slice(2), decisions = JSON.parse(readFileSync(file, 'utf8')), { assets, entries } = readLibrary(folders), { approved, rejected, refused } = check(decisions, assets, entries);
  console.log(`${decisions.reviewer}, ${decisions.reviewed_on}: ${approved} ready for publication, ${rejected} rejected, ${refused.length} need attention\n${refused.join('\n')}`);
  process.exitCode = refused.length ? 1 : 0;
}
