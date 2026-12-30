/** The media library is a row of finished parts. Every part is a folder with candidates, evidence and identities; parts are never rewritten. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

export function readLibrary(folders) {
  const parts = folders.map(folder => {
    const json = name => JSON.parse(readFileSync(path.join(folder, `${name}.json`), 'utf8'));
    return { name: path.basename(folder), assets: json('candidates').assets, entries: json('evidence').entries, identities: json('identities') };
  });
  const seen = new Set();
  for (const { assets } of parts) for (const { id } of assets) { if (seen.has(id)) throw new Error(`${id}: in two parts of the library`); seen.add(id); }
  const subjects = new Map(parts.flatMap(p => p.identities.subjects).map(s => [`${s.type}:${s.id}`, s]));
  return { assets: parts.flatMap(p => p.assets), entries: parts.flatMap(p => p.entries), subjects: [...subjects.values()], part: new Map(parts.flatMap(p => p.assets.map(a => [a.id, p.name]))) };
}
