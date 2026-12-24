#!/usr/bin/env node
/**
 * Content factory: one compact fact sheet per entity, cached source fetches, incremental checks.
 *
 *   sheet <circuit>            known facts, hidden drafts, sources, gaps (what a writer needs, nothing else)
 *   fetch <url> [<url>...]     polite cached snapshot; prints outcome and local text path
 *   find <url> <words...>      sentences of a cached source that contain all words
 *   check <circuit>... | --all structure, numbers, EN/UK, F1DB, source tokens; unchanged content is skipped
 *   packet <circuit>           every displayed sentence without a current verdict, with candidate passages
 *   verdicts <circuit> <file>  record an independent checker's verdicts, bound to sentence hashes
 *   merge-sources              fold fetched rows into docs/editorial/circuit-evidence/source-status.json
 *   store                      rebuild the reusable fact store index (circuits, constructors, drivers)
 *   matrix                     tier coverage of all 78 circuits
 *
 * A passing check proves structure and token support only. Factual status comes from `verdicts`.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { F1dbIndex, checkCandidate, extractClaims, findPassages, loadCorpus, missingTokens, normalizeWhitespace, sourceId, ukNameMap } from '../packages/editorial-evidence/src/index.ts';
import { sha256 } from '../packages/editorial-policy/src/index.ts';

const root = resolve(import.meta.dirname, '..');
const at = path => join(root, path);
const json = path => JSON.parse(readFileSync(at(path), 'utf8'));
const save = (path, value) => { mkdirSync(dirname(at(path)), { recursive: true }); writeFileSync(at(path), `${JSON.stringify(value, null, 1)}\n`); };
const STATUS = 'docs/editorial/circuit-evidence/source-status.json';
const DOSSIER = 'apps/web/src/components/editorial/circuit-dossiers/';
const VERDICTS = 'docs/editorial/fact-store/verdicts/circuit/';
const ROWS = '.grid-atlas/source-rows/', CACHE = '.grid-atlas/check-cache/';
const archive = json('docs/editorial/circuit-completion/archive/f1db-v2026.17.0-circuit-facts.json');
const names = json('docs/editorial/names/uk-name-table.json').entries;
const circuits = new Map(archive.circuits.map(c => [c.circuit_id, c]));
const words = text => (text ?? '').trim().split(/\s+/).filter(Boolean).length;

/** Depth is a guide, not a proof of quality. S = venues whose own history shaped the championship. */
const TIER_S = new Set(['monaco', 'monza', 'silverstone', 'spa-francorchamps', 'nurburgring', 'interlagos', 'montreal', 'suzuka']);
export const GUIDE = { S: 1500, A: 500, B: 150 };
export const tierOf = id => TIER_S.has(id) ? 'S' : circuits.get(id).races.length >= 10 ? 'A' : 'B';

let statusCache;
const statuses = () => {
  if (statusCache) return statusCache;
  statusCache = existsSync(at(STATUS)) ? json(STATUS) : {};
  if (existsSync(at(ROWS))) for (const f of readdirSync(at(ROWS))) { const row = json(ROWS + f); statusCache[row.source_id] = row; }
  return statusCache;
};
const snapshotPath = url => { const hash = statuses()[sourceId(url)]?.text_sha256; const path = hash && at(`.grid-atlas/source-snapshots/${hash}.txt`); return path && existsSync(path) ? path : null; };
const snapshot = url => { const path = snapshotPath(url); return path ? readFileSync(path, 'utf8') : null; };
const corpus = loadCorpus(root);
const blocksOf = id => corpus.blocks.filter(b => b.circuit_id === id && !b.kind.startsWith('corner'));
/** Text the production page renders: the dossier plus the short public summary or the legacy history. */
const shown = id => blocksOf(id).filter(b => b.kind.startsWith('dossier_') || (corpus.legacy.includes(id) ? b.kind.startsWith('legacy_') : b.kind === 'short_summary'));
const docsOf = urls => [...new Set(urls)].flatMap(url => { const text = snapshot(url); return text ? [{ source_id: sourceId(url), url, text }] : []; });
const dataset = new F1dbIndex(archive, ukNameMap(names));
const verdictsOf = id => existsSync(at(`${VERDICTS}${id}.json`)) ? json(`${VERDICTS}${id}.json`).verdicts : {};
const digits = {
  en: s => s.replace(/(?<=\d),(?=\d{3}\b)/g, '').match(/\d+(?:\.\d+)?/g)?.sort() ?? [],
  uk: s => s.replace(/(?<=\d)[ \u00a0\u202f](?=\d{3}\b)/g, '').match(/\d+(?:[.,]\d+)?/g)?.map(n => n.replace(',', '.')).sort() ?? [],
};
const COMMON = new Set(['grands', "drivers'", "constructors'", "teams'"]);
const sentenceKey = c => sha256(`${c.en}\n${c.uk ?? ''}`).slice(0, 16);

function sheet(id) {
  const c = circuits.get(id), d = json(`${DOSSIER}${id}.json`), tier = tierOf(id), verdicts = verdictsOf(id);
  const visible = shown(id), hidden = blocksOf(id).filter(b => !visible.includes(b));
  const sources = [...new Set(blocksOf(id).flatMap(b => b.cited_urls))].map(url => ({ url, text: snapshotPath(url)?.replace(`${root}/`, '') ?? null, outcome: statuses()[sourceId(url)]?.outcome ?? 'not_fetched' }));
  const people = [...new Set(c.races.flatMap(r => [...r.winners, ...(r.pole ?? [])]))];
  const kinds = new Set(d.sections.map(s => s.kind));
  const count = {}; for (const r of c.races) for (const w of r.winners) count[w] = (count[w] ?? 0) + 1;
  return { circuit_id: id, name: c.name, tier, guide_words: GUIDE[tier], shown_words: visible.reduce((n, b) => n + words(b.en), 0),
    missing_sections: ['origins', 'formula1_history', 'defining_moment', 'legacy_present_day'].filter(k => !kinds.has(k)),
    missing_layouts: c.layouts.length > 1 ? c.layouts.map(l => l.layout_id).filter(l => !d.layout_timeline.some(t => t.layout_id === l)) : [],
    place: c.fields, layouts: c.layouts.map(l => `${l.layout_id}: ${l.length_km} km, ${l.turns} turns, ${l.seasons[0]}-${l.seasons.at(-1)}`),
    races: c.races.map(r => `${r.date} ${r.name} | won ${r.winners.join('+') || 'no result yet'} | pole ${(r.pole ?? []).join('+')}`),
    most_wins: Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 4),
    shown_text: visible.map(b => ({ id: b.block_id, en: b.en, uk: b.uk })),
    hidden_researched_text: hidden.map(b => ({ id: b.block_id, en: b.en, uk: b.uk, sources: b.cited_urls })),
    known_problems: d.inconsistencies, limitations: d.limitations,
    rejected: Object.values(verdicts).filter(v => v.verdict !== 'supported').map(v => `${v.verdict}: ${v.en} — ${v.note ?? ''}`),
    uk_names: Object.fromEntries(names.filter(n => people.includes(n.key)).map(n => [n.key, n.uk])), sources };
}

async function fetchAll(urls) {
  const { check } = await import('./source-fetch.mjs');
  for (const url of urls) {
    const id = sourceId(url), known = statuses()[id];
    if (!(known && snapshotPath(url)) && known?.outcome !== 'gone') { statusCache[id] = await check({ url, source_id: id }); save(`${ROWS}${id}.json`, statusCache[id]); }
    const row = statuses()[id];
    console.log(JSON.stringify({ url, outcome: row.outcome, chars: row.text_chars ?? 0, text: snapshotPath(url)?.replace(`${root}/`, '') ?? null }));
  }
}

function checkCircuit(id) {
  const errors = [], c = circuits.get(id), d = json(`${DOSSIER}${id}.json`);
  const blocks = shown(id).filter(b => b.kind.startsWith('dossier_'));
  const all = docsOf(blocksOf(id).flatMap(b => b.cited_urls)).map(x => x.text).join('\n') + JSON.stringify(c).replace(/-/g, ' ');
  const seen = new Map();
  for (const s of d.sections) {
    for (const src of s.sources) {
      if (!src.publisher || !src.locator) errors.push(`${s.id}: source needs publisher and locator`);
      if (/wikipedia\.org/.test(src.url)) errors.push(`${s.id}: tertiary source ${src.url}`);
    }
    if (!s.sources.some(src => snapshot(src.url))) errors.push(`${s.id}: none of its sources has readable cached text (${s.sources.map(src => `${statuses()[sourceId(src.url)]?.outcome ?? 'run fetch'} ${src.url}`).join('; ')})`);
    if (!s.sources.length) errors.push(`${s.id}: no source`);
    if (s.kind === 'defining_moment' ? !c.races.some(r => r.season === s.year) : s.year !== null) errors.push(`${s.id}: year must be an F1DB season for defining_moment and null otherwise`);
  }
  if (new Set(d.sections.map(s => s.id)).size !== d.sections.length) errors.push('duplicate section id');
  for (const b of blocks) {
    if (!/[А-Яа-яІіЇїЄєҐґ]/.test(b.uk)) errors.push(`${b.block_id}: Ukrainian text missing`);
    if (String(digits.en(b.en)) !== String(digits.uk(b.uk))) errors.push(`${b.block_id}: EN/UK numbers differ: ${digits.en(b.en)} | ${digits.uk(b.uk)}`);
    for (const claim of extractClaims(b)) {
      for (const k of checkCandidate(claim, dataset)) if (k.status === 'conflict') errors.push(`${claim.claim_id}: F1DB conflict: ${k.detail}`);
      const missing = missingTokens(claim.en.replace(/['’]s\b/g, ''), all).flatMap(m => m.split(/,\s+/)).filter(m => !(/^\d+$/.test(m) && all.includes(m)) && !COMMON.has(m.toLowerCase()) && !all.toLowerCase().includes(m.toLowerCase().replace(/['’]s?$/, '').replaceAll('’', "'")) && !all.toLowerCase().includes(m.toLowerCase().replaceAll("'", '’').replace(/’s?$/, '')));
      if (missing.length) errors.push(`${claim.claim_id}: not in any fetched source or F1DB: ${missing.join(', ')} — "${claim.en}"`);
      const key = claim.en.toLowerCase().replace(/[^a-z0-9 ]/g, '');
      if (seen.has(key)) errors.push(`${claim.claim_id}: repeats ${seen.get(key)}`); else seen.set(key, claim.claim_id);
    }
  }
  return errors;
}

function check(ids) {
  let failed = 0, cached = 0;
  for (const id of ids) {
    const inputs = blocksOf(id).flatMap(b => [b.en, b.uk, ...b.cited_urls.map(u => statuses()[sourceId(u)]?.text_sha256 ?? '')]).join('\n');
    const hash = sha256(readFileSync(import.meta.filename, 'utf8') + inputs + readFileSync(at(`${DOSSIER}${id}.json`), 'utf8')), path = `${CACHE}${id}.json`;
    if (existsSync(at(path)) && json(path).hash === hash) { cached++; continue; }
    const errors = checkCircuit(id);
    if (errors.length) { failed++; console.log(`FAIL ${id}\n  ${errors.join('\n  ')}`); } else save(path, { hash });
  }
  console.log(JSON.stringify({ checked: ids.length - cached, unchanged: cached, failed }));
  process.exitCode = failed ? 1 : 0;
}

function packet(id) {
  const verdicts = verdictsOf(id), facts = circuits.get(id);
  const pending = shown(id).flatMap(b => extractClaims(b).map(c => ({ c, b }))).filter(({ c }) => !verdicts[sentenceKey(c)]);
  return { circuit_id: id, name: facts.name, f1db: { layouts: facts.layouts.map(l => `${l.layout_id} ${l.length_km}km ${l.turns}t ${l.seasons[0]}-${l.seasons.at(-1)}`), races: facts.races.map(r => `${r.date} ${r.winners.join('+')} pole:${(r.pole ?? []).join('+')}`) },
    sources: [...new Set(pending.flatMap(({ b }) => b.cited_urls))].map((url, i) => ({ n: i, url, text: snapshotPath(url)?.replace(`${root}/`, '') ?? null })),
    sentences: pending.map(({ c, b }) => ({ key: sentenceKey(c), block: b.block_id, en: c.en, uk: c.uk ?? b.uk,
      f1db: checkCandidate(c, dataset).map(k => `${k.status}: ${k.detail}`), passages: findPassages(c.en, docsOf(b.cited_urls)).map(p => ({ url: p.url, text: p.text })) })) };
}

function record(id, file) {
  const input = JSON.parse(readFileSync(resolve(file), 'utf8')), known = verdictsOf(id);
  const current = new Map(shown(id).flatMap(extractClaims).map(c => [sentenceKey(c), c]));
  const allowed = new Set(['supported', 'partial', 'unsupported', 'contradicted', 'source_unavailable']);
  if (!input.checker) throw new Error('checker is required');
  for (const v of input.verdicts) {
    const claim = current.get(v.key);
    if (!claim) throw new Error(`${v.key}: no such displayed sentence`);
    if (!allowed.has(v.verdict)) throw new Error(`${v.key}: verdict ${v.verdict}`);
    let evidence = null;
    if (v.url && v.quote) { // store a locator and a hash, never third-party text
      const text = normalizeWhitespace(snapshot(v.url) ?? ''), quote = normalizeWhitespace(v.quote), offset = text.indexOf(quote);
      if (offset < 0) throw new Error(`${v.key}: quote is not in ${v.url}`);
      evidence = { url: v.url, offset, length: quote.length, sha256: sha256(quote) };
    }
    if (v.verdict === 'supported' && !evidence && !v.f1db) throw new Error(`${v.key}: supported needs url+quote or f1db`);
    known[v.key] = { en: claim.en, verdict: v.verdict, ...(evidence ? { evidence } : {}), ...(v.f1db ? { f1db: v.f1db } : {}), ...(v.note ? { note: v.note } : {}), checker: input.checker, checked_on: new Date().toISOString().slice(0, 10) };
  }
  for (const key of Object.keys(known)) if (!current.has(key)) delete known[key];
  save(`${VERDICTS}${id}.json`, { circuit_id: id, note: 'AI checker, separate from the writer. Not a human review.', verdicts: known });
  const tally = {}; for (const v of Object.values(known)) tally[v.verdict] = (tally[v.verdict] ?? 0) + 1;
  console.log(JSON.stringify({ circuit: id, displayed: current.size, unchecked: [...current.keys()].filter(k => !known[k]).length, ...tally }));
}

export function matrix() {
  return archive.circuits.map(({ circuit_id: id, races }) => {
    const v = Object.values(verdictsOf(id)), claims = shown(id).flatMap(extractClaims), en = shown(id).reduce((n, b) => n + words(b.en), 0), uk = shown(id).reduce((n, b) => n + words(b.uk), 0);
    const hosts = new Set(shown(id).flatMap(b => b.cited_urls).map(u => new URL(u).hostname.replace(/^www\./, ''))).size;
    const sections = json(`${DOSSIER}${id}.json`).sections.map(s => s.kind);
    return { circuit_id: id, tier: tierOf(id), races: races.length, words_en: en, words_uk: uk, guide: GUIDE[tierOf(id)], source_hosts: hosts, sections: [...new Set(sections)].sort().join('+'), sentences: claims.length, supported: v.filter(x => x.verdict === 'supported').length, unresolved: v.filter(x => x.verdict !== 'supported').length, unchecked: claims.length - v.length };
  });
}

/** Reusable facts: one line per sourced sentence, indexed by every driver, constructor and circuit it names. */
function store() {
  const facts = [], add = (owner, id, en, urls, state) => facts.push({ id, owner, en, urls: [...new Set(urls)], state });
  for (const id of circuits.keys()) { const v = verdictsOf(id); for (const b of blocksOf(id)) for (const c of extractClaims(b)) add(`circuit:${id}`, c.claim_id, c.en, b.cited_urls, v[sentenceKey(c)]?.verdict ?? 'unchecked'); }
  for (const a of json('apps/web/src/components/editorial/constructor-encyclopedia.json').articles) for (const s of a.sections)
    extractClaims({ block_id: s.id, circuit_id: a.constructor_id, kind: 'dossier_historical_fact', file: '', json_path: '', en: s.body.en, uk: s.body.uk, cited_urls: [], year_label: null }).forEach(c => add(`constructor:${a.constructor_id}`, c.claim_id, c.en, s.sources.map(x => x.url), 'unchecked'));
  const drivers = join(root, 'docs/editorial/drivers');
  const walk = dir => existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('en.json') ? [join(dir, e.name)] : []) : [];
  for (const f of walk(drivers)) { const d = JSON.parse(readFileSync(f, 'utf8')); if (!d.driver_id || !d.claims) continue; const src = new Map(d.sources.map(s => [s.source_id, s.source_url]));
    for (const c of d.claims) add(`driver:${d.driver_id}`, c.claim_id ?? c.id, c.text ?? c.claim ?? c.statement ?? '', (c.evidence ?? c.sources ?? []).map(e => src.get(e.source_id ?? e)).filter(Boolean), 'unchecked'); }
  mkdirSync(at('docs/editorial/fact-store'), { recursive: true });
  writeFileSync(at('docs/editorial/fact-store/facts.jsonl'), facts.map(f => JSON.stringify(f)).join('\n') + '\n');
  console.log(JSON.stringify({ facts: facts.length, owners: new Set(facts.map(f => f.owner)).size }));
}

const [command, ...args] = process.argv.slice(2);
if (process.argv[1] === import.meta.filename) {
  if (command === 'sheet') console.log(JSON.stringify(sheet(args[0]), null, 1));
  else if (command === 'fetch') await fetchAll(args);
  else if (command === 'find') { const text = snapshot(args[0]); if (!text) throw new Error('fetch the source first');
    console.log(normalizeWhitespace(text).split(/(?<=[.!?])\s+/).filter(s => args.slice(1).every(w => s.toLowerCase().includes(w.toLowerCase()))).slice(0, 12).map(s => s.slice(0, 600)).join('\n---\n') || 'no match'); }
  else if (command === 'check') check(args[0] === '--all' ? [...circuits.keys()] : args);
  else if (command === 'packet') console.log(JSON.stringify(packet(args[0]), null, 1));
  else if (command === 'verdicts') record(args[0], args[1]);
  else if (command === 'merge-sources') { save(STATUS, Object.fromEntries(Object.entries(statuses()).sort(([a], [b]) => a.localeCompare(b)))); console.log('merged'); }
  else if (command === 'store') store();
  else if (command === 'matrix') { const rows = matrix(); console.log([Object.keys(rows[0]).join(','), ...rows.map(r => Object.values(r).join(','))].join('\n')); }
  else { console.error('see the header for commands'); process.exitCode = 2; }
}
