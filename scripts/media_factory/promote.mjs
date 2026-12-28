/** Move pictures approved by a person into the public registry. Prints the plan; writes only with --write.
 *
 * node scripts/media_factory/promote.mjs <batch folder> <folder with web copies> <decisions.json> [--write]
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseMediaRegistry } from '../../apps/web/src/components/media/registry.ts';
import { validateLocalFile } from '../../apps/web/src/components/media/local-file.mjs';
import { approvedAssets } from './publication.ts';

const [batch, web, file] = process.argv.slice(2), write = process.argv.includes('--write');
const root = path.resolve(import.meta.dirname, '../..'), json = p => JSON.parse(readFileSync(p, 'utf8'));
const target = path.join(root, 'apps/web/src/components/media/publication.json'), snapshot = path.join(root, 'docs/media/pilot-identities.json');
const { assets } = json(path.join(batch, 'candidates.json')), { entries } = json(path.join(batch, 'evidence.json'));
const copies = Object.fromEntries(entries.map(v => [v.id, v.web])), checks = Object.fromEntries(entries.map(v => [v.id, v.checks]));
const decisions = json(file), approved = approvedAssets(assets, copies, decisions, checks);
const publication = json(target), ids = new Set(approved.map(a => a.id)), identities = json(snapshot);
publication.assets = [...publication.assets.filter(a => !ids.has(a.id)), ...approved];
const have = new Set(identities.subjects.map(s => `${s.type}:${s.id}`)), used = new Set(approved.map(a => `${a.subject.type}:${a.subject.id}`));
identities.subjects.push(...json(path.join(batch, 'identities.json')).subjects.filter(s => used.has(`${s.type}:${s.id}`) && !have.has(`${s.type}:${s.id}`)));
parseMediaRegistry(publication, identities.subjects, decisions.reviewed_on, 'publication', [], identities.layouts);
console.log(`${approved.length} approved by ${decisions.reviewer}, ${Object.keys(decisions.decisions).length - approved.length} rejected${write ? '' : '; nothing written'}`);
if (write) {
  for (const asset of approved) {
    const to = path.join(root, 'apps/web/public', asset.delivery.local_path);
    mkdirSync(path.dirname(to), { recursive: true });
    copyFileSync(path.join(web, `${asset.id}.webp`), to);
    validateLocalFile(asset, path.join(root, 'apps/web/public'));
  }
  writeFileSync(target, `${JSON.stringify(publication, null, 2)}\n`);
  writeFileSync(snapshot, `${JSON.stringify(identities, null, 2)}\n`);
}
