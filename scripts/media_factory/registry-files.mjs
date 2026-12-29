/** Changes of the public registry of one checkout. Everything is computed and checked first; files are touched only at the end. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseMediaRegistry } from '../../apps/web/src/components/media/registry.ts';
import { validateLocalFile } from '../../apps/web/src/components/media/local-file.mjs';
import { siteOrder } from './placement.mjs';

const json = file => JSON.parse(readFileSync(file, 'utf8'));
const save = (file, value) => { writeFileSync(`${file}.new`, `${JSON.stringify(value, null, 2)}\n`); renameSync(`${file}.new`, file); };
export const paths = root => ({ registry: path.join(root, 'apps/web/src/components/media/publication.json'), identities: path.join(root, 'docs/media/pilot-identities.json'),
  log: path.join(root, 'docs/media/media-factory/withdrawals.json'), files: path.join(root, 'apps/web/public') });

/** The registry with the approved records in it. Records of other origin stay first and untouched; ours are put in the order the site needs. */
export function merged(publication, approved, evidence) {
  const fresh = new Map(approved.map(a => [a.id, a]));
  for (const old of publication.assets) if (fresh.has(old.id) && old.status === 'withdrawn') throw new Error(`${old.id}: was withdrawn; an id never returns`);
  const all = [...publication.assets.filter(a => !fresh.has(a.id)), ...approved], ours = a => evidence.has(a.id);
  return { ...publication, assets: [...all.filter(a => !ours(a)), ...siteOrder(all.filter(ours), evidence)] };
}

export function publish({ root, web, approved, evidence, subjects, asOf, write }) {
  const at = paths(root), publication = merged(json(at.registry), approved, evidence), identities = json(at.identities);
  const have = new Set(identities.subjects.map(s => `${s.type}:${s.id}`)), used = new Set(approved.map(a => `${a.subject.type}:${a.subject.id}`));
  identities.subjects.push(...subjects.filter(s => used.has(`${s.type}:${s.id}`) && !have.has(`${s.type}:${s.id}`)));
  parseMediaRegistry(publication, identities.subjects, asOf, 'publication', [], identities.layouts);
  // the bytes are checked where they lie, before anything is copied
  for (const asset of approved) validateLocalFile({ ...asset, delivery: { ...asset.delivery, local_path: `/${asset.id}.webp` } }, web);
  if (!write) return publication;
  const added = [];
  try {
    for (const asset of approved) {
      const to = path.join(at.files, asset.delivery.local_path);
      mkdirSync(path.dirname(to), { recursive: true });
      if (!existsSync(to)) added.push(to);
      copyFileSync(path.join(web, `${asset.id}.webp`), to);
      validateLocalFile(asset, at.files);
    }
    save(at.identities, identities);
    save(at.registry, publication);
  } catch (error) { for (const file of added) rmSync(file, { force: true }); throw error; }
  return publication;
}

/** Take photographs back. The record and the review stay as history; the file goes; the reason is written down. */
export function withdraw({ root, ids, by, reason, on, write }) {
  if (!by?.trim() || !reason?.trim()) throw new Error('A withdrawal needs the name of a person and a reason');
  const at = paths(root), publication = json(at.registry), identities = json(at.identities), log = existsSync(at.log) ? json(at.log) : { withdrawals: [] }, files = [];
  for (const id of ids) {
    const asset = publication.assets.find(a => a.id === id);
    if (asset?.status !== 'verified') throw new Error(`${id}: ${asset ? `already ${asset.status}` : 'not in the public registry'}`);
    asset.status = 'withdrawn';
    if (asset.delivery.local_path) files.push(asset.delivery.local_path);
    log.withdrawals.push({ id, by: by.trim(), on, reason: reason.trim(), file: asset.delivery.local_path, content_sha256: asset.content_sha256 });
  }
  parseMediaRegistry(publication, identities.subjects, on, 'publication', [], identities.layouts);
  if (write) {
    // first the page stops asking for the file, then the file goes
    save(at.registry, publication);
    save(at.log, log);
    for (const file of files) rmSync(path.join(at.files, file), { force: true });
  }
  return { publication, files };
}
