/** Exact identities of the archive release: the only names a photograph may be attached to. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const TYPES = { drivers: 'driver', constructors: 'constructor', circuits: 'circuit', races: 'race' };
/** The releases the site knows: .17 is imported first, .23 is what production shows. */
export const RELEASES = { '0f1717eaebae646b7ced9ca96f6be3282c1c1d435d0a9d75f2c00f40feb7d2a8': 'v2026.17.0', '05ed5fda08177dfd69eae523955acbf46c032f5cdf01315388463bcc7f9c681e': 'v2026.23.0' };

export const f1dbRows = (archive, name) => JSON.parse(execFileSync('unzip', ['-p', archive, `f1db-${name}.json`], { encoding: 'utf8', maxBuffer: 1 << 28 }));

export function readArchive(file) {
  const release = RELEASES[createHash('sha256').update(readFileSync(file)).digest('hex')];
  if (!release) throw new Error(`${file}: not one of the pinned F1DB releases`);
  const rows = Object.fromEntries(Object.entries(TYPES).map(([name, type]) => [type, new Map(f1dbRows(file, name).map(r => [String(r.id), r]))]));
  return { release, rows };
}

/** Everything that is wrong with the links of one record; an empty list when each points at an existing row and they agree. */
export function linkProblems(asset, entry, { release, rows }) {
  const problems = [], unknown = (type, id) => { if (!rows[type]?.has(String(id))) problems.push(`${release}: unknown ${type} ${id}`); };
  unknown(asset.subject.type, asset.subject.id);
  for (const [name, type] of Object.entries(TYPES)) for (const id of entry.links[name] ?? []) unknown(type, id);
  const own = Object.keys(TYPES).find(k => TYPES[k] === asset.subject.type);
  if (!(entry.links[own] ?? []).map(String).includes(asset.subject.id)) problems.push(`the subject ${asset.subject.type} ${asset.subject.id} is not among the links`);
  for (const id of entry.links.races ?? []) {
    const race = rows.race.get(String(id));
    if (!race) continue;
    if (asset.historical_context.year && race.year !== asset.historical_context.year) problems.push(`race ${id} is of ${race.year}, the picture of ${asset.historical_context.year}`);
    if (entry.links.seasons?.length && !entry.links.seasons.includes(race.year)) problems.push(`race ${id} is of a season that is not linked`);
    if (entry.links.circuits?.length && !entry.links.circuits.includes(race.circuitId)) problems.push(`race ${id} was not held at ${entry.links.circuits}`);
  }
  return problems;
}
