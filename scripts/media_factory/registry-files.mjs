/** Changes of the public registry of one checkout. Everything is computed and checked first; files are touched only at the end. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { parseMediaRegistry } from '../../apps/web/src/components/media/registry.ts';
import { validateLocalFile } from '../../apps/web/src/components/media/local-file.mjs';
import { siteOrder } from './placement.mjs';

const json = file => JSON.parse(readFileSync(file, 'utf8'));
const save = (file, value) => { writeFileSync(`${file}.new`, `${JSON.stringify(value, null, 2)}\n`); renameSync(`${file}.new`, file); };
export const paths = root => ({ registry: path.join(root, 'apps/web/src/components/media/publication.json'), identities: path.join(root, 'docs/media/pilot-identities.json'),
  presentation: path.join(root, 'apps/web/src/components/media/presentation.json'),
  renditions: path.join(root, 'apps/web/src/components/media/renditions.json'),
  log: path.join(root, 'docs/media/media-factory/withdrawals.json'), files: path.join(root, 'apps/web/public') });

/** The registry with the approved records in it. Records of other origin stay first and untouched; ours are put in the order the site needs. */
export function merged(publication, approved, evidence) {
  const fresh = new Map(approved.map(a => [a.id, a]));
  for (const old of publication.assets) if (fresh.has(old.id) && old.status === 'withdrawn') throw new Error(`${old.id}: was withdrawn; an id never returns`);
  const all = [...publication.assets.filter(a => !fresh.has(a.id)), ...approved], ours = a => evidence.has(a.id);
  return { ...publication, assets: [...all.filter(a => !ours(a)), ...siteOrder(all.filter(ours), evidence)] };
}

/** How the approved photographs are shown: the point a crop must keep, who and what is linked, the kind of picture.
 *  This is kept apart from the signed record on purpose: a better crop is no reason to ask about the rights again. */
export function presentation(publication, evidence, before = { records: {} }) {
  const shown = publication.assets.filter(a => a.status === 'verified'), ids = new Set(shown.map(a => a.id));
  const own = shown.filter(a => evidence.has(a.id)).map(a => { const e = evidence.get(a.id); return [a.id, { focus: e.focus, people: e.links.drivers ?? [], races: (e.links.races ?? []).map(String), picture: e.picture }]; });
  const records = { ...Object.fromEntries(Object.entries(before.records).filter(([id]) => ids.has(id))), ...Object.fromEntries(own) };
  return { schema_version: 1, records: Object.fromEntries(Object.entries(records).sort(([a], [b]) => a < b ? -1 : 1)) };
}
const shownBefore = file => existsSync(file) ? json(file) : undefined;

/** Renew only the way published photographs are shown and their order. The signed records stay byte for byte the same. */
export function present({ root, evidence, write }) {
  const at = paths(root), publication = json(at.registry), next = merged(publication, [], evidence), old = shownBefore(at.presentation), view = presentation(next, evidence, old);
  const changed = Object.keys(view.records).filter(id => JSON.stringify(view.records[id]) !== JSON.stringify(old?.records[id])), moved = next.assets.some((a, i) => a.id !== publication.assets[i].id);
  if (write) { if (moved) save(at.registry, next); save(at.presentation, view); }
  return { changed, moved };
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
    save(at.presentation, presentation(publication, evidence, shownBefore(at.presentation)));
    save(at.registry, publication);
  } catch (error) { for (const file of added) rmSync(file, { force: true }); throw error; }
  return publication;
}

/** Sizes for screens, made by pipeline.mjs from the originals. They belong to the signed file by its checksum and are no part of the signed record. */
export function addSizes({ root, files, write }) {
  const at = paths(root), publication = json(at.registry), made = new Map(json(path.join(files, 'manifest.json')).photographs.map(p => [p.id, p])), records = {}, copies = [];
  for (const asset of publication.assets) {
    const p = made.get(asset.id);
    if (asset.status !== 'verified' || p?.signed.sha256 !== asset.content_sha256) continue;
    const list = new Map();
    for (const f of p.files) {
      // never larger than the signed file and never of another shape
      if (f.width > asset.image.width || Math.abs(f.width / f.height / (asset.image.width / asset.image.height) - 1) > 0.01) continue;
      const to = `/media/w${f.width}/${asset.subject.type}/${asset.id}.${f.type.split('/')[1]}`, from = path.join(files, p.folder, f.name);
      if (createHash('sha256').update(readFileSync(from)).digest('hex') !== f.sha256) throw new Error(`${asset.id}: ${f.name} was changed`);
      list.set(to, { path: to, type: f.type, width: f.width, height: f.height, sha256: f.sha256 });
      copies.push([from, path.join(at.files, to)]);
    }
    if (list.size) records[asset.id] = { source_sha256: asset.content_sha256, files: [...list.values()] };
  }
  const old = existsSync(at.renditions) ? json(at.renditions).records : {}, now = new Set(Object.values(records).flatMap(x => x.files.map(f => f.path)));
  if (write) {
    for (const [from, to] of copies) { mkdirSync(path.dirname(to), { recursive: true }); copyFileSync(from, to); }
    save(at.renditions, { schema_version: 1, records: Object.fromEntries(Object.entries(records).sort(([a], [b]) => a < b ? -1 : 1)) });
    for (const f of Object.values(old).flatMap(x => x.files)) if (!now.has(f.path)) rmSync(path.join(at.files, f.path), { force: true });
  }
  return records;
}

/** Take photographs back. The record and the review stay as history; the file goes; the reason is written down. */
export function withdraw({ root, ids, by, reason, on, write }) {
  if (!by?.trim() || !reason?.trim()) throw new Error('A withdrawal needs the name of a person and a reason');
  const at = paths(root), publication = json(at.registry), identities = json(at.identities), log = existsSync(at.log) ? json(at.log) : { withdrawals: [] }, files = [], sizes = existsSync(at.renditions) ? json(at.renditions) : null;
  for (const id of ids) {
    const asset = publication.assets.find(a => a.id === id);
    if (asset?.status !== 'verified') throw new Error(`${id}: ${asset ? `already ${asset.status}` : 'not in the public registry'}`);
    asset.status = 'withdrawn';
    if (asset.delivery.local_path) files.push(asset.delivery.local_path);
    if (sizes?.records[id]) { files.push(...sizes.records[id].files.map(f => f.path)); delete sizes.records[id]; }
    log.withdrawals.push({ id, by: by.trim(), on, reason: reason.trim(), file: asset.delivery.local_path, content_sha256: asset.content_sha256 });
  }
  parseMediaRegistry(publication, identities.subjects, on, 'publication', [], identities.layouts);
  if (write) {
    // first the page stops asking for the file, then the file goes
    save(at.registry, publication);
    if (sizes) save(at.renditions, sizes);
    if (existsSync(at.presentation)) save(at.presentation, presentation(publication, new Map(), json(at.presentation)));
    save(at.log, log);
    for (const file of files) rmSync(path.join(at.files, file), { force: true });
  }
  return { publication, files };
}
