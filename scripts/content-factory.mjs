#!/usr/bin/env node
/**
 * Content factory: one compact fact sheet per entity, cached source fetches, incremental checks.
 *
 *   sheet <circuit> | constructor:<id>  known facts, hidden drafts, sources, gaps (what a writer needs, nothing else)
 *   fetch <url> [<url>...]     polite cached snapshot; prints outcome and local text path
 *   find <url> <words...>      sentences of a cached source that contain all words
 *   check <circuit>... | --all structure, numbers, EN/UK, F1DB, source tokens; unchanged content is skipped
 *   packet <circuit>           every displayed sentence without a current verdict, with candidate passages
 *   verdicts <circuit> <file> [checker]  record an independent checker's verdicts, bound to sentence hashes
 *   fixes <circuit> <file>     apply the replacements a checker proposed
 *   findings <circuit>...      sentences that need an edit, with the checker's note
 *   review                     local page .grid-atlas/HUMAN_REVIEW.html: sensitive statements that the second check left open
 *   decisions <file>           record the owner's exported decisions (docs/editorial/fact-store/human-decisions.json)
 *   merge-sources              fold fetched rows into docs/editorial/circuit-evidence/source-status.json
 *   store [<editorial dir>]    rebuild the reusable fact store index (circuits, constructors, drivers)
 *   pack|build|morepack|extend|checkpack|accept  constructors, see content-factory-constructors.mjs
 *   reuse <year>...            pages already cached for other articles that speak about these seasons
 *   races                      checked season sentences by Grand Prix, docs/editorial/races/season-facts-by-race.json
 *   drivers                    pages, checked sentences and drafts about each driver, see content-factory-drivers.mjs
 *   batch constructors         tiers and measured gaps of all 187 constructors
 *   matrix [constructors|seasons|races|drivers]  states of all entities of a category
 *   review constructors        the constructors' queue for a person
 *
 * A passing check proves structure and token support only. Factual status comes from `verdicts`.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { F1dbIndex, checkCandidate, displayedBlocks, extractClaims, findPassages, loadCorpus, missingTokens, normalizeWhitespace, sourceId, ukNameMap } from '../packages/editorial-evidence/src/index.ts';
import { constructorTools } from './content-factory-constructors.mjs';
import { CONTEXT, DRIVER_FACTS, DRIVER_GUIDE, DRIVER_TIERS, driverContexts } from './content-factory-drivers.mjs';
import { AI_VERIFIED, SENSITIVE, needsSecondCheck, sensitiveTools } from './content-factory-sensitive.mjs';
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
/** Text the circuit page renders. */
const shown = id => displayedBlocks(root, blocksOf(id));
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
    if (!(known?.text_chars >= 200 && snapshotPath(url)) && known?.outcome !== 'gone') { statusCache[id] = await check({ url, source_id: id }); save(`${ROWS}${id}.json`, statusCache[id]); }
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
      const missing = missingTokens(claim.en.replace(/['’]s\b/g, ''), all).flatMap(m => m.split(/,\s+/)).filter(m => !(/^\d+$/.test(m) && all.includes(m)) && !(m.startsWith('0.') && all.includes(m.slice(1))) && !COMMON.has(m.toLowerCase()) && !all.toLowerCase().includes(m.toLowerCase().replace(/['’]s?$/, '').replaceAll('’', "'")) && !all.toLowerCase().includes(m.toLowerCase().replaceAll("'", '’').replace(/’s?$/, '')));
      if (missing.length) errors.push(`${claim.claim_id}: not in any fetched source or F1DB: ${missing.join(', ')} — "${claim.en}"`);
      const key = claim.en.toLowerCase().replace(/[^a-z0-9 ]/g, '');
      if (seen.has(key)) errors.push(`${claim.claim_id}: repeats ${seen.get(key)}`); else seen.set(key, claim.claim_id);
    }
  }
  const verdicts = verdictsOf(id);
  for (const b of shown(id).filter(x => x.kind.startsWith('dossier_'))) for (const c of extractClaims(b)) { const url = verdicts[sentenceKey(c)]?.evidence?.url; if (url && !b.cited_urls.includes(url)) errors.push(`${c.claim_id}: its verdict rests on ${url}, which the section does not cite`); }
  return errors;
}

/** Apply a checker's replacements ([{n, en, uk}], numbered as in the last packet). The new sentences then need a verdict from another checker. */
function applyFixes(id, file) {
  const items = json(`${PACKETS}${id}.json`), paths = [`${DOSSIER}${id}.json`, 'apps/web/src/components/editorial/circuit-narratives-v3.json', 'apps/web/src/components/editorial/circuit-history-stories.tsx'];
  const escaped = text => JSON.stringify(text).slice(1, -1), manual = []; let edits = 0;
  for (const fix of JSON.parse(readFileSync(resolve(file), 'utf8'))) for (const lang of ['en', 'uk']) {
    const old = items[fix.n - 1]?.[lang], next = fix[lang]; if (old === next || (!old && !next)) continue;
    const path = old && paths.find(p => readFileSync(at(p), 'utf8').split(escaped(old)).length === 2), text = path && readFileSync(at(path), 'utf8');
    if (!path || (!next && text.includes(`"${escaped(old)}"`))) { manual.push(`${fix.n} ${lang}: ${next || '(remove)'}`); continue; }
    writeFileSync(at(path), next ? text.replace(escaped(old), () => escaped(next)) : text.includes(` ${escaped(old)}`) ? text.replace(` ${escaped(old)}`, '') : text.replace(`${escaped(old)} `, '')); edits++;
  }
  console.log(JSON.stringify({ circuit: id, edits, by_hand: manual }));
}

function check(ids) {
  let failed = 0, cached = 0;
  for (const id of ids) {
    const inputs = JSON.stringify(verdictsOf(id)) + blocksOf(id).flatMap(b => [b.en, b.uk, ...b.cited_urls.map(u => statuses()[sourceId(u)]?.text_sha256 ?? '')]).join('\n');
    const hash = sha256(readFileSync(import.meta.filename, 'utf8') + inputs + readFileSync(at(`${DOSSIER}${id}.json`), 'utf8')), path = `${CACHE}${id}.json`;
    if (existsSync(at(path)) && json(path).hash === hash) { cached++; continue; }
    const errors = checkCircuit(id);
    if (errors.length) { failed++; console.log(`FAIL ${id}\n  ${errors.join('\n  ')}`); } else save(path, { hash });
  }
  console.log(JSON.stringify({ checked: ids.length - cached, unchanged: cached, failed }));
  process.exitCode = failed ? 1 : 0;
}

const PACKETS = '.grid-atlas/packets/';
/** Compact text for one reading: numbered sentences, each with its best passages plus the sentence before and after. */
function packet(id) {
  const verdicts = verdictsOf(id), facts = circuits.get(id), items = [], out = [`# ${id} — ${facts.name}`, `F1DB layouts: ${facts.layouts.map(l => `${l.length_km}km/${l.turns}t ${l.seasons[0]}-${l.seasons.at(-1)}`).join('; ')}`, `F1DB races (date winner/pole): ${facts.races.map(r => `${r.date} ${r.winners.join('+')}/${(r.pole ?? []).join('+')}`).join('; ')}`];
  const split = new Map();
  for (const b of shown(id)) {
    const docs = docsOf(b.cited_urls.filter(u => !/github\.com\/f1db/.test(u))), printed = new Map(); let head = false;
    for (const c of extractClaims(b)) {
      const key = sentenceKey(c); if (verdicts[key]) continue;
      if (!head) { out.push(`\n## ${b.block_id}`, ...b.cited_urls.map((u, n) => `source ${n + 1}: ${u}${snapshotPath(u) ? '' : ' (no readable text)'}`)); if (!c.uk) out.push(`UK (whole section): ${b.uk}`); head = true; }
      const passages = docs.flatMap(d => findPassages(c.en, [d])).sort((x, y) => y.score - x.score).slice(0, 3).map(p => {
        if (!split.has(p.url)) split.set(p.url, normalizeWhitespace(snapshot(p.url)));
        const text = split.get(p.url), at = Math.max(0, text.indexOf(p.raw)), from = Math.max(0, at - 120);
        return { url: p.url, quote: normalizeWhitespace(text.slice(from, at + Math.min(p.raw.length, 380) + 120)) }; });
      items.push({ key, passages, en: c.en, uk: c.uk });
      const checks = checkCandidate(c, dataset).filter(x => x.status === 'supported').map(x => x.detail).join(' | ');
      out.push(`[${items.length}] EN: ${c.en}${c.uk ? `\n    UK: ${c.uk}` : ''}${checks ? `\n    F1DB ok: ${checks}` : ''}`);
      passages.forEach((p, n) => { const ref = printed.get(p.quote); out.push(`    (${n + 1}) s${b.cited_urls.indexOf(p.url) + 1}: ${ref ? `same as [${ref}]` : p.quote}`); if (!ref) printed.set(p.quote, `${items.length}](${n + 1})`.replace('](', '-').replace(')', '')); });
    }
  }
  save(`${PACKETS}${id}.json`, items);
  return out.join('\n');
}

/** `3 S 2` = sentence 3 supported by passage 2; `3 S f1db`; `3 S <url> | <exact quote>`; `4 P what is wrong`; optional ` ## UK: note`. */
function parseVerdicts(id, text) {
  const items = json(`${PACKETS}${id}.json`), kinds = { S: 'supported', P: 'partial', U: 'unsupported', C: 'contradicted', N: 'source_unavailable' };
  return text.split('\n').filter(l => /^\d+ /.test(l)).map(line => {
    const [main, ...extra] = line.split(' ## '), uk = extra.join('; '), [, n, kind, rest = ''] = main.match(/^(\d+) ([SPUCN])\s*(.*)$/) ?? [], item = items[n - 1];
    if (!item) throw new Error(`cannot read: ${line}`);
    const v = { key: item.key, verdict: kinds[kind], note: [kind === 'S' ? '' : rest, uk].filter(Boolean).join(' ') || undefined };
    if (kind !== 'S') return v;
    if (/^f1db/i.test(rest)) return { ...v, f1db: 'pinned archive row' };
    if (/^\d+$/.test(rest.trim())) { const p = item.passages[rest - 1]; if (!p) throw new Error(`no passage: ${line}`); return { ...v, url: p.url, quote: p.quote }; }
    const [url, quote] = rest.split(' | '); return { ...v, url, quote };
  });
}

/** Sentences that need an edit: not supported, or with a note on the Ukrainian. */
const findings = ids => ids.flatMap(id => { const v = verdictsOf(id); return shown(id).flatMap(b => extractClaims(b).filter(c => { const x = v[sentenceKey(c)]; return x && (x.verdict !== 'supported' || /UK:/.test(x.note ?? '')); })
  .map(c => `${b.block_id} [${v[sentenceKey(c)].verdict}]\n  EN: ${c.en}\n  UK: ${c.uk ?? b.uk}\n  NOTE: ${v[sentenceKey(c)].note}`)); }).join('\n');

function record(id, file, checker) {
  const raw = readFileSync(resolve(file), 'utf8'), input = raw.startsWith('{') ? JSON.parse(raw) : { checker, verdicts: parseVerdicts(id, raw) }, known = verdictsOf(id);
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

const constructors = () => constructorTools({ at, json, save, snapshot, names, articles: new Map(json(HISTORY).articles.map(a => [a.constructor_id, a])) });
/** The research drafts of the season arcs: their text and evidence links are the start of a season pack, never its proof. */
function seasonDrafts() {
  const dir = 'docs/editorial/season-arcs/', drafts = new Map();
  for (const f of readdirSync(at(dir)).filter(f => f.startsWith('title-deciders')).sort()) for (const part of readFileSync(at(dir + f), 'utf8').split(/^## (?=\d{4} )/m).slice(1)) {
    const body = lang => part.match(new RegExp(`^### ${lang} [^\\n]*\\n([\\s\\S]*?)(?=^###|^\\*\\*Evidence|^---)`, 'm'))?.[1].replace(/\*\*|\s*\[\d+-[A-Z]+\]/g, '').replace(/\s+/g, ' ').trim() ?? '';
    drafts.set(part.slice(0, 4), { body: { en: body('EN'), uk: body('UK') }, sources: [...new Set(part.match(/https:\/\/[^\s;)>]+/g) ?? [])].map(url => ({ url })) });
  }
  return drafts;
}
const seasons = () => { const drafts = seasonDrafts(); return constructorTools({ at, json, save, snapshot, names, kind: 'season',
  articles: new Map(Array.from({ length: 77 }, (_, i) => String(1950 + i)).map(y => [y, { sections: drafts.has(y) ? [drafts.get(y)] : [], research_limitations: 'The article names the sources it rests on; events they do not describe are left out.' }])) }); };
/** Single races: the checked season sentences, facts of other articles that name the race and year, and the season's pages are its starting stock. */
const RACE_TIERS = 'docs/editorial/races/tiers.json', RACE_GUIDE = { A: 400, B: 200, C: 80 };
const races = () => { const tiers = json(RACE_TIERS), base = seasons(), pages = existsSync(at('.grid-atlas/season-sources.json')) ? json('.grid-atlas/season-sources.json') : {}, angles = existsSync(at('.grid-atlas/races/angles.json')) ? json('.grid-atlas/races/angles.json') : {}, cache = new Map();
  const stored = readFileSync(at('docs/editorial/fact-store/facts.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(f => !f.owner.startsWith('driver:') && !['unsupported', 'contradicted'].includes(f.state));
  // 1950-2025 from the release the site is pinned to, 2026 from the one that closes the season
  const list = Object.assign({}, ...['v2026.17.0', 'v2026.23.0'].map(v => json(`docs/editorial/races/archive/f1db-${v}-race-facts.json`).races));
  const context = id => { if (cache.has(id)) return cache.get(id); const year = id.slice(0, 4), round = +id.slice(5), v = base.verdicts(year), f = list[id], named = new RegExp(`\\b(${[f.name.slice(5), ...f.terms.slice(3)].join('|')})\\b`);
    const season = (base.dossier(year)?.sections ?? []).flatMap(s => s.sentences).filter(x => x.rounds?.includes(round) && v[base.keyOf(x)]?.verdict === 'supported').map(x => ({ en: x.en, uk: x.uk, f1db: v[base.keyOf(x)].f1db, proofs: [...v[base.keyOf(x)].evidence ?? [], ...v[base.keyOf(x)].sensitive?.evidence ?? []] }));
    const elsewhere = stored.filter(x => x.en.includes(year) && named.test(x.en)).slice(0, 6);
    const value = { tier: tiers[id], angle: angles[id], season, elsewhere, proofs: season.flatMap(s => s.proofs), near: [...new Set([...season.flatMap(s => s.proofs.map(e => e.url)), ...elsewhere.flatMap(x => x.urls), ...(pages[year] ?? [])])] };
    cache.set(id, value); return value; };
  return constructorTools({ at, json, save, snapshot, names, kind: 'race', context, articles: new Map(Object.keys(list).map(id => [id, { sections: [], research_limitations: 'The story names the sources it rests on; events they do not describe are left out.' }])) }); };
/** The corners of one circuit. `R4` on a sentence means it holds for layout 4 only; without a mark it holds wherever the corner stood. */
const corners = () => constructorTools({ at, json, save, snapshot, names, kind: 'corner', context: id => { const f = `.grid-atlas/corners/marks/${id}.json`; return existsSync(at(f)) ? json(f) : { marks: [], known: [] }; },
  articles: new Map(Object.keys(json('docs/editorial/circuit-corners/archive/f1db-v2026.17.0-corner-facts.json').corners).map(id => [id, { sections: [], research_limitations: 'A corner without a sourced name stays unnamed, and turn numbers appear only for the layout of a dated numbered map.' }])) });
/** Biographies: every identity of the archive; the pages and checked sentences about each are gathered by `drivers context`. */
const drivers = () => { let boiler; const context = id => { const f = `${CONTEXT}${id}.json`; return existsSync(at(f)) ? json(f) : { tier: 'C', own: [], known: [], drafts: [] }; };
  Object.defineProperty(context, 'boiler', { get: () => boiler ??= new Set(existsSync(at('.grid-atlas/drivers/boiler.json')) ? json('.grid-atlas/drivers/boiler.json') : []) });
  return constructorTools({ at, json, save, snapshot, names, kind: 'driver', context, articles: new Map(driverIds().map(id => [id, { sections: [], research_limitations: 'The article names the sources it rests on; what they do not tell about this life is left out.' }])) }); };
let driverList; const driverIds = () => driverList ??= Object.keys(json(DRIVER_FACTS).drivers);
/** Seasons are named by their year and races by year and round, so one command serves every category. */
const toolsFor = id => id.startsWith('corners-') ? corners() : /^\d{4}$/.test(id) ? seasons() : /^\d{4}-\d{2}$/.test(id) ? races() : driverIds().includes(id) ? drivers() : constructors();
const toolsOfCategory = cat => cat === 'seasons' ? seasons() : cat === 'races' ? races() : cat === 'corners' ? corners() : cat === 'drivers' ? drivers() : constructors();
const toolsOf = file => toolsFor(readFileSync(resolve(file), 'utf8').match(/^@(\S+)/m)?.[1] ?? '');
const today = () => new Date().toISOString().slice(0, 10);

/** S = world champions (constructors since 1958, or the car of a drivers' champion); A = a podium or 50 starts. */
const CONSTRUCTOR_S = new Set(['alfa-romeo', 'maserati']);
const HISTORY = 'apps/web/src/components/editorial/constructor-encyclopedia.json', CONSTRUCTORS = 'docs/editorial/constructors/';
const constructorTier = i => i.totalChampionshipWins || CONSTRUCTOR_S.has(i.id) ? 'S' : i.totalPodiums || i.totalRaceStarts >= 50 ? 'A' : 'B';
const runs = years => years.reduce((out, y) => { const last = out.at(-1); if (last && y === last[1] + 1) last[1] = y; else out.push([y, y]); return out; }, []).map(([a, b]) => a === b ? `${a}` : `${a}-${b}`).join(', ');

/** What a constructor needs next. A 60-word text about a car with one or two starts may already be complete, so it is checked before anything is written. */
const constructorWork = r => r.words_en >= r.guide || (r.tier === 'B' && r.starts <= 2) ? 'check_first' : r.words_en >= 150 && r.sources >= 2 ? 'extend' : 'research';
/** Packs share sources: the Indianapolis cars of 1950-1960, otherwise the decade of the first season. */
const constructorPack = (r, seasons, country) => `${r.tier}-${r.work}-${country === 'united-states-of-america' && Math.max(...seasons) <= 1960 ? 'indianapolis' : `${Math.floor(Math.min(...seasons) / 10) * 10}s`}`;

function constructorRows() {
  const articles = new Map(json(HISTORY).articles.map(a => [a.constructor_id, a]));
  return json(`${CONSTRUCTORS}encyclopedia-187/profiles.json`).profiles.map(p => {
    const a = articles.get(p.constructor_id), i = p.identity, en = a.sections.map(s => s.body.en).join(' '), tier = constructorTier(i);
    const urls = [...new Set(a.sections.flatMap(s => s.sources.map(x => x.url)))];
    const row = { constructor_id: i.id, tier, starts: i.totalRaceStarts, wins: i.totalRaceWins, titles: i.totalChampionshipWins, words_en: words(en), words_uk: words(a.sections.map(s => s.body.uk).join(' ')), guide: GUIDE[tier],
      source_hosts: new Set(urls.map(u => new URL(u).hostname.replace(/^www\./, ''))).size, reader_meta_text: /Grid Atlas/.test(en) ? 1 : 0, needs_work: words(en) < GUIDE[tier] || urls.length < 2 || /Grid Atlas/.test(en) ? 1 : 0, sources: urls.length, readable_sources: urls.filter(snapshotPath).length };
    row.work = constructorWork(row); row.pack = constructorPack(row, p.activity_seasons, i.countryId);
    return { profile: p, article: a, urls, row };
  });
}

function constructorSheet(id) {
  const entry = constructorRows().find(r => r.row.constructor_id === id);
  if (!entry) throw new Error(`unknown constructor ${id}`);
  const { profile: p, article: a, urls, row } = entry, name = p.identity.name;
  const heading = new RegExp(`^#{2,3} .*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
  const drafts = ['batch-01-founders', '../constructor-arcs'].flatMap(dir => readdirSync(at(CONSTRUCTORS + dir)).filter(f => f.endsWith('.md') && !/README|AUDIT|PREVIEW|VERIFICATION/.test(f)).flatMap(f =>
    readFileSync(at(`${CONSTRUCTORS}${dir}/${f}`), 'utf8').split(/\n(?=#{2,3} )/).filter(part => heading.test(part)).map(text => ({ file: join(dir, f), text }))));
  const elsewhere = existsSync(at('docs/editorial/fact-store/facts.jsonl')) ? readFileSync(at('docs/editorial/fact-store/facts.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
    .filter(f => f.owner !== `constructor:${id}` && f.state !== 'unsupported' && f.state !== 'contradicted' && new RegExp(`\\b${name}\\b`).test(f.en)).sort((x, y) => (y.state === 'supported') - (x.state === 'supported')).slice(0, 25) : [];
  return { ...row, name, full_name: p.identity.fullName, country: p.identity.countryId, seasons: runs(p.activity_seasons),
    championships: p.constructor_classifications.filter(c => c.championshipWon).map(c => c.year), engines: Object.entries(Object.groupBy(p.entrant_engine_relationships, r => r.engineManufacturerId)).map(([e, rs]) => `${e}: ${runs([...new Set(rs.map(r => r.year))].sort())}`),
    main_drivers: [...p.driver_relationships].sort((x, y) => y.result_rows - x.result_rows).slice(0, 12).map(d => `${d.source_name} ${runs(d.seasons)}`),
    shown_text: a.sections.map(s => ({ id: s.id, en: s.body.en, uk: s.body.uk, sources: s.sources.map(x => x.url) })), limitations: a.research_limitations,
    unused_drafts: drafts, reusable_facts: elsewhere.map(f => ({ from: f.owner, state: f.state, en: f.en, urls: f.urls })),
    sources: urls.map(url => ({ url, text: snapshotPath(url)?.replace(`${root}/`, '') ?? null })) };
}

const DECISIONS = 'docs/editorial/fact-store/human-decisions.json';
/** Deaths, injuries, legal matters: flagged by a checker or by the word list, and due the second check. */
const sensitive = id => { const v = verdictsOf(id); return shown(id).flatMap(b => extractClaims(b).flatMap(c => { const key = sentenceKey(c), x = v[key]; return needsSecondCheck(c.en, x) ? [{ circuit: id, block: b, claim: c, key, verdict: x }] : []; })); };
const verified = s => s.verdict?.sensitive?.status === AI_VERIFIED;
const decisions = () => existsSync(at(DECISIONS)) ? json(DECISIONS).decisions : {};

function review() {
  // Site ids are created at import, so the stable link to a circuit is its text in the repository.
  const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root }).toString().trim(), pageOf = id => `https://github.com/vlovers/grid-atlas/blob/${branch}/${DOSSIER}${id}.json`;
  const done = decisions(), evidence = x => { if (!x?.evidence) return x?.f1db ? 'Рядок зафіксованого архіву F1DB' : ''; const t = normalizeWhitespace(snapshot(x.evidence.url) ?? ''); return t.slice(Math.max(0, x.evidence.offset - 150), x.evidence.offset + x.evidence.length + 150); };
  const items = [...circuits.keys()].flatMap(sensitive).filter(s => !done[s.key] && !verified(s)).map(s => ({ key: s.key, group: circuits.get(s.circuit).name, page: pageOf(s.circuit), context: s.block.uk, en: s.claim.en, uk: s.claim.uk ?? s.block.uk, url: s.verdict?.evidence?.url ?? s.block.cited_urls[0], quote: evidence(s.verdict), ai: s.verdict?.verdict ?? 'unchecked' }));
  const data = JSON.stringify(items).replace(/</g, '\\u003c');
  writeFileSync(at('.grid-atlas/HUMAN_REVIEW.html'), readFileSync(at('scripts/human-review.template.html'), 'utf8').replace('"__ITEMS__"', () => data));
  console.log(JSON.stringify({ statements: items.length, decided: Object.keys(done).length, file: at('.grid-atlas/HUMAN_REVIEW.html') }));
}

/** The constructors' own queue: a page with the source quotes, kept out of the repository, and a list without them. */
function reviewConstructors() {
  const c = constructors(), done = decisions(), branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root }).toString().trim(), cell = t => `"${String(t).replace(/"/g, '""')}"`;
  const items = c.all().flatMap(id => c.sensitive(id, SENSITIVE)).filter(s => !verified(s)), open = items.filter(s => !done[s.key]);
  const quote = v => (v?.evidence ?? []).map(e => normalizeWhitespace(snapshot(e.url) ?? '').slice(e.offset, e.offset + e.length)).join(' … ') || (v?.f1db ? 'Рядок архіву F1DB' : '');
  const page = open.map(s => ({ key: s.key, group: s.name, page: `https://github.com/vlovers/grid-atlas/blob/${branch}/${CONSTRUCTORS}dossiers/${s.constructor_id}.json`, context: s.context, en: s.en, uk: s.uk, url: s.url, quote: quote(s.verdict), ai: s.verdict?.verdict ?? 'unchecked' }));
  writeFileSync(at('.grid-atlas/HUMAN_REVIEW_CONSTRUCTORS.html'), readFileSync(at('scripts/human-review.template.html'), 'utf8').replace('"__ITEMS__"', () => JSON.stringify(page).replace(/</g, '\\u003c')));
  writeFileSync(at(`${CONSTRUCTORS}HUMAN_REVIEW.csv`), `${['key,constructor_id,decision,en,uk,source', ...items.map(s => [s.key, s.constructor_id, done[s.key]?.decision ?? 'waiting', cell(s.en), cell(s.uk), s.url].join(','))].join('\n')}\n`);
  console.log(JSON.stringify({ statements: items.length, waiting: open.length, file: at('.grid-atlas/HUMAN_REVIEW_CONSTRUCTORS.html') }));
}
function constructorMatrix() {
  const c = constructors(), done = decisions();
  return constructorRows().map(({ row }) => { const s = c.state(row, row.constructor_id, SENSITIVE, done), [a, b] = s.sensitive_check.split('/'); return { ...s, status: s.structural_check === 'passed' && s.claim_check === 'all_supported' && s.stored_evidence === 'matches' && a === b ? 'EDITORIAL_READY' : 'blocked' }; });
}

function decide(file) {
  const input = JSON.parse(readFileSync(resolve(file), 'utf8')), known = decisions(), valid = new Set([...constructors().all().flatMap(id => constructors().sensitive(id, SENSITIVE)).map(s => s.key), ...[...circuits.keys()].flatMap(sensitive).map(s => s.key)]);
  if (!input.reviewer) throw new Error('reviewer is required');
  for (const [key, d] of Object.entries(input.decisions)) { if (!valid.has(key)) throw new Error(`${key}: no such statement now`); if (!['approved', 'change'].includes(d.decision)) throw new Error(`${key}: ${d.decision}`); known[key] = { ...d, reviewer: input.reviewer, on: input.on }; }
  save(DECISIONS, { note: 'Decisions of a person, exported from HUMAN_REVIEW.html. Never written by an agent.', decisions: known });
  console.log(JSON.stringify({ recorded: Object.keys(input.decisions).length, total: Object.keys(known).length }));
}

/** Every sensitive statement of a category, with the sentence before it, in one shape for the second check. */
export const sensitiveItems = (cat, every = false) => cat === 'circuits'
  ? [...circuits.keys()].flatMap(id => (every ? shown(id).flatMap(b => extractClaims(b).map(c => ({ circuit: id, block: b, claim: c, key: sentenceKey(c), verdict: verdictsOf(id)[sentenceKey(c)] }))) : sensitive(id)).map(s => { const all = extractClaims(s.block), i = all.findIndex(c => sentenceKey(c) === s.key); return { key: s.key, owner: id, name: circuits.get(id).name, en: s.claim.en, uk: s.claim.uk ?? s.block.uk, aligned: Boolean(s.claim.uk), before: all[i - 1]?.en, block: s.block, verdict: s.verdict, f1db: s.verdict?.f1db, evidence: [s.verdict?.evidence].filter(Boolean) }; }))
  : (c => c.all().flatMap(id => { const all = c.dossier(id)?.sections.flatMap(s => s.sentences) ?? []; return c.sensitive(id, every ? /./ : SENSITIVE, every).map(s => ({ key: s.key, owner: id, name: s.name, en: s.en, uk: s.uk, aligned: true, before: all[all.findIndex(x => c.keyOf(x) === s.key) - 1]?.en, verdict: s.verdict, f1db: s.verdict?.f1db, evidence: s.verdict?.evidence ?? [], ...(cat === 'races' ? { pages: c.pagesOf(id) } : {}) })); }))(toolsOfCategory(cat));
/** Same edit as `fixes`, for one statement at a time. */
function rewriteCircuit(id, changes) {
  const paths = [`${DOSSIER}${id}.json`, 'apps/web/src/components/editorial/circuit-narratives-v3.json', 'apps/web/src/components/editorial/circuit-history-stories.tsx'], escaped = text => JSON.stringify(text).slice(1, -1), moved = new Map();
  for (const { item, to } of changes) { if (!item.aligned) throw new Error(`${item.key}: EN and UK sentences are not aligned, edit by hand`);
    for (const lang of ['en', 'uk']) { const old = escaped(item[lang]), path = paths.find(p => readFileSync(at(p), 'utf8').split(old).length === 2); if (!path) throw new Error(`${item.key}: ${lang} text not found once`);
      const text = readFileSync(at(path), 'utf8'); if (!to && text.includes(`"${old}"`)) throw new Error(`${item.key}: the only sentence of its block`);
      writeFileSync(at(path), to ? text.replace(old, () => escaped(to[lang])) : text.includes(` ${old}`) ? text.replace(` ${old}`, '') : text.replace(`${old} `, '')); }
    if (to) moved.set(item.key, sentenceKey(to)); }
  return moved;
}
const sensitiveCheck = () => sensitiveTools({ at, json, save, snapshot, items: sensitiveItems, tools: toolsOfCategory, applyCircuitFix: rewriteCircuit, urls: () => Object.values(statuses()).map(r => r.url).filter(Boolean),
  verdictFile: (cat, id) => cat === 'circuits' ? `${VERDICTS}${id}.json` : `docs/editorial/fact-store/verdicts/${cat.slice(0, -1)}/${id}.json` });

const QUESTIONS = 'docs/editorial/circuit-completion/OPEN_QUESTIONS.csv';
export function matrix() {
  const done = decisions(), questions = existsSync(at(QUESTIONS)) ? readFileSync(at(QUESTIONS), 'utf8').split('\n').slice(1) : [];
  return archive.circuits.map(({ circuit_id: id, races }) => {
    const mine = sensitive(id), claims = shown(id).flatMap(extractClaims), known = verdictsOf(id), v = claims.map(c => known[sentenceKey(c)]).filter(Boolean), en = shown(id).reduce((n, b) => n + words(b.en), 0), uk = shown(id).reduce((n, b) => n + words(b.uk), 0);
    const hosts = new Set(shown(id).flatMap(b => b.cited_urls).map(u => new URL(u).hostname.replace(/^www\./, ''))).size;
    const sections = json(`${DOSSIER}${id}.json`).sections.map(s => s.kind);
    return { circuit_id: id, tier: tierOf(id), races: races.length, words_en: en, words_uk: uk, guide: GUIDE[tierOf(id)], source_hosts: hosts, sections: [...new Set(sections)].sort().join('+'), sentences: claims.length, supported: v.filter(x => x.verdict === 'supported').length, unresolved: v.filter(x => x.verdict !== 'supported').length, unchecked: claims.length - v.length,
      // Six separate states; none of them stands in for another.
      editorial_coverage: en >= GUIDE[tierOf(id)] ? 'guide_reached' : 'below_guide', structural_check: checkCircuit(id).filter(e => !/not in any fetched source|none of its sources has readable/.test(e)).length ? 'failed' : 'passed',
      claim_check: v.length < claims.length ? 'incomplete' : v.every(x => x.verdict === 'supported') ? 'all_supported' : 'has_unresolved', sensitive_check: `${mine.filter(m => verified(m) || done[m.key]?.decision === 'approved').length}/${mine.length}`,
      open_questions: questions.filter(q => q.replace(/^"([^"]+)"/, "$1").startsWith(`${id},`)).length };
  });
}

/** Reusable facts: one line per sourced sentence, indexed by every driver, constructor and circuit it names. */
function store(extra) {
  const facts = [], add = (owner, id, en, urls, state) => facts.push({ id, owner, en, urls: [...new Set(urls)], state });
  for (const id of circuits.keys()) { const v = verdictsOf(id); for (const b of blocksOf(id)) for (const c of extractClaims(b)) add(`circuit:${id}`, c.claim_id, c.en, b.cited_urls, v[sentenceKey(c)]?.verdict ?? 'unchecked'); }
  for (const a of json('apps/web/src/components/editorial/constructor-encyclopedia.json').articles) for (const s of a.sections)
    extractClaims({ block_id: s.id, circuit_id: a.constructor_id, kind: 'dossier_historical_fact', file: '', json_path: '', en: s.body.en, uk: s.body.uk, cited_urls: [], year_label: null }).forEach(c => add(`constructor:${a.constructor_id}`, c.claim_id, c.en, s.sources.map(x => x.url), 'unchecked'));
  // The richest dossier of each driver wins; a second directory may hold drafts from another checkout.
  const walk = dir => existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : /(^|\.)en(\.|$)/.test(e.name) || dir.endsWith('/en') ? [join(dir, e.name)] : []) : [];
  const drivers = new Map();
  for (const f of [at('docs/editorial'), ...extra.map(d => resolve(d))].flatMap(d => ['drivers', 'dossiers', 'pilots', 'biography-expansion-batch-2/dossiers'].flatMap(s => walk(join(d, s)))).filter(f => f.endsWith('.json'))) {
    const d = JSON.parse(readFileSync(f, 'utf8')); if (!d.driver_id || !d.claims?.length) continue;
    if (JSON.stringify(d.claims).length > JSON.stringify(drivers.get(d.driver_id)?.claims ?? '').length) drivers.set(d.driver_id, d); }
  for (const [id, d] of [...drivers].sort()) { const src = new Map(d.sources.map(s => [s.source_id, s.source_url]));
    for (const c of d.claims) add(`driver:${id}`, c.claim_id, c.statement, (c.evidence ?? []).map(e => src.get(e.source_id)).filter(Boolean), 'unchecked'); }
  mkdirSync(at('docs/editorial/fact-store'), { recursive: true });
  writeFileSync(at('docs/editorial/fact-store/facts.jsonl'), facts.map(f => JSON.stringify(f)).join('\n') + '\n');
  console.log(JSON.stringify({ facts: facts.length, owners: new Set(facts.map(f => f.owner)).size }));
}

/** All 77 seasons; the length guide is the owner's: 1000 words, and 2000 for the most significant ones. */
const GREAT_SEASONS = new Set(['1950', '1976', '1988', '1994', '2009', '2021']);
function seasonMatrix() {
  const c = seasons(), done = decisions(), drafts = seasonDrafts();
  const shared = new Set(['constructor_id', 'season_id', 'tier', 'starts', 'wins', 'titles']);
  return Object.entries(c.facts).map(([id, f]) => { const all = c.state({ tier: '', guide: GREAT_SEASONS.has(id) ? 2000 : 1000 }, id, SENSITIVE, done), states = Object.fromEntries(Object.entries(all).filter(([k]) => !shared.has(k)));
    return { season: id, races: f.lines.filter(l => /^R\d+ /.test(l)).length, research_draft: drafts.has(id) ? 'yes' : 'no', ...states,
      status: states.structural_check === 'passed' && states.claim_check === 'all_supported' && states.stored_evidence === 'matches' && new Set(states.sensitive_check.split('/')).size === 1 ? 'EDITORIAL_READY' : c.dossier(id) ? 'blocked' : 'not_written' }; });
}

function raceMatrix() {
  const c = races(), done = decisions(), tiers = json(RACE_TIERS);
  return Object.entries(c.facts).map(([id, f]) => { const hidden = new Set(['constructor_id', 'race_id', 'starts', 'wins', 'titles']), s = Object.fromEntries(Object.entries(c.state({ tier: tiers[id], guide: RACE_GUIDE[tiers[id]] }, id, SENSITIVE, done)).filter(([k]) => !hidden.has(k)));
    return { race: id, name: f.name.slice(5), ...s, status: s.structural_check === 'passed' && s.claim_check === 'all_supported' && s.stored_evidence === 'matches' && new Set(s.sensitive_check.split('/')).size === 1 ? 'EDITORIAL_READY' : c.dossier(id) ? 'blocked' : 'not_written' }; });
}

/** Pages already read for circuits, constructors and other seasons that also speak about this year: the most relevant first. */
function reuseSources(years) {
  const pages = Object.values(statuses()).filter(r => r.url && r.text_chars >= 200).flatMap(r => { const text = snapshot(r.url); return text && !/wikipedia|wikimedia|github\.com|lapledger|racedatahub|gdecarli|circuitsofthepast|imdb|\/en\/racing\/|\/results?[/.]/.test(r.url) ? [{ url: r.url, text }] : []; });
  const file = '.grid-atlas/season-reuse.json', all = existsSync(at(file)) ? json(file) : {}, own = json('.grid-atlas/season-sources.json');
  for (const y of years) { const inText = new RegExp(`\\b${y}\\b`, 'g');
    all[y] = pages.map(p => ({ url: p.url, n: (p.text.match(inText) ?? []).length + (p.url.includes(y) ? 8 : 0) })).filter(p => p.n >= 3 && !(own[y] ?? []).includes(p.url)).sort((a, b) => b.n - a.n).slice(0, 14).map(p => p.url);
    console.log(`${y}: ${all[y].join(' ')}`); }
  save(file, all);
}

/** One of the owner's six states for every driver. A finished text still waits for the editor: nothing here is a human approval. */
function driverMatrix() {
  const c = drivers(), done = decisions(), tiers = json(DRIVER_TIERS), draft = new Map(readFileSync(at('docs/editorial/drivers/production/DRIVERS_917.csv'), 'utf8').split('\n').slice(1).map(l => l.split(',')).filter(l => l.includes('yes')).map(l => [l[0], true]));
  return Object.entries(c.facts).map(([id, f]) => { const { tier, priority } = tiers[id], d = c.dossier(id), s = d ? c.state({ tier, guide: DRIVER_GUIDE[tier] }, id, SENSITIVE, done) : {}, [a, b] = (s.sensitive_check ?? '0/0').split('/'), ready = s.structural_check === 'passed' && s.claim_check === 'all_supported' && s.stored_evidence === 'matches' && a === b;
    return { driver_id: id, name: f.name.replace(',', ''), priority, tier, starts: f.starts, wins: f.wins, titles: f.titles, first: f.first ?? '', last: f.last ?? '', older_draft: draft.has(id) ? 'yes' : 'no', sections: s.sections ?? 0, sentences: s.sentences ?? 0, words_en: s.words_en ?? 0, words_uk: s.words_uk ?? 0, source_hosts: s.source_hosts ?? 0,
      structural_check: s.structural_check ?? '', claim_check: s.claim_check ?? '', stored_evidence: s.stored_evidence ?? '', sensitive_check: s.sensitive_check ?? '', open_questions: s.open_questions ?? 0, status: ready ? 'AUTOMATED_CHECK_PASSED' : d ? 'NEEDS_CHECK' : draft.has(id) ? 'DRAFT' : 'NO_BIOGRAPHY', publication: ready ? 'NEEDS_EDITOR_DECISION' : '' }; });
}

const RACES = 'docs/editorial/races/season-facts-by-race.json';
/** Checked sentences and their sources by Grand Prix, from the round marks of the season articles: the start of each race's own story. */
function raceFacts() {
  const c = seasons(), out = {};
  for (const [year, f] of Object.entries(c.facts)) { const d = c.dossier(year), path = `docs/editorial/fact-store/verdicts/season/${year}.json`, v = d && existsSync(at(path)) ? json(path).verdicts : {};
    for (const l of f.lines) { const [, round, date, name] = l.match(/^R(\d+) (\S+) (.*?), \d+ laps/) ?? []; if (!round) continue;
      const mine = (d?.sections ?? []).flatMap(s => s.sentences).filter(x => x.rounds?.includes(+round)).map(x => ({ x, v: v[sentenceKey(x)] })).filter(x => x.v?.verdict === 'supported');
      out[`${year}-${round.padStart(2, '0')}`] = { date, race: name, sentences: mine.map(({ x }) => ({ en: x.en, uk: x.uk })), sources: [...new Set(mine.flatMap(m => [...(m.v.evidence ?? []), ...(m.v.sensitive?.evidence ?? [])].map(e => e.url)))] }; } }
  save(RACES, out); const rows = Object.values(out); console.log(JSON.stringify({ races: rows.length, with_facts: rows.filter(r => r.sentences.length).length, sentences: rows.reduce((n, r) => n + r.sentences.length, 0) }));
}

const [command, ...args] = process.argv.slice(2);
if (process.argv[1] === import.meta.filename) {
  if (command === 'sheet') console.log(JSON.stringify(args[0].startsWith('constructor:') ? constructorSheet(args[0].slice(12)) : sheet(args[0]), null, 1));
  else if (command === 'fetch') await fetchAll(args);
  else if (command === 'find') { const text = snapshot(args[0]); if (!text) throw new Error('fetch the source first');
    console.log(normalizeWhitespace(text).split(/(?<=[.!?])\s+/).filter(s => args.slice(1).every(w => s.toLowerCase().includes(w.toLowerCase()))).slice(0, 12).map(s => s.slice(0, 600)).join('\n---\n') || 'no match'); }
  else if (command === 'check') check(args[0] === '--all' ? [...circuits.keys()] : args);
  else if (command === 'packet') console.log(args.map(packet).join('\n\n'));
  else if (command === 'verdicts') record(...args);
  else if (command === 'fixes') applyFixes(...args);
  else if (command === 'findings') console.log(findings(args));
  else if (command === 'merge-sources') { const cited = new Set(corpus.blocks.flatMap(b => b.cited_urls).map(sourceId)), old = json(STATUS);
    save(STATUS, Object.fromEntries(Object.entries(statuses()).filter(([id]) => id in old || cited.has(id)).sort(([a], [b]) => a.localeCompare(b)))); console.log('merged'); }
  else if (command === 'pack') { const cap = args[0].startsWith('--cap=') ? +args.shift().slice(6) : undefined, c = toolsFor(args[0]); console.log(args.map(id => c.pack(id, cap)).join('\n\n')); }
  else if (command === 'build') toolsOf(args[0]).build(resolve(args[0]), today());
  else if (command === 'morepack') { const seen = readFileSync(resolve(args.shift()), 'utf8'), c = toolsFor(args[0]); console.log(args.map(id => c.morepack(id, seen)).join('\n\n')); }
  else if (command === 'extend') toolsOf(args[0]).extend(resolve(args[0]));
  else if (command === 'checkpack') { const c = toolsFor(args[0]); console.log(args.map(c.checkpack).filter(Boolean).join('\n\n')); }
  else if (command === 'accept') toolsOf(args[0]).accept(resolve(args[0]), args[1], today());
  else if (command === 'sensitive') { const s = sensitiveCheck(); if (args[0] === 'sample') console.log(s.sample(args[1], +args[2], args[3])); else if (args[0] === 'pack') { const keys = args[2] && JSON.parse(readFileSync(resolve(args[2].slice(7)), 'utf8')); console.log(s.pack(args[1], keys && new Set(Array.isArray(keys) ? keys : Object.keys(keys)), keys && !Array.isArray(keys) ? keys : undefined)); } else s.accept(resolve(args[1]), args[2], today()); }
  else if (command === 'review') { if (args[0] === 'constructors') reviewConstructors(); else review(); }
  else if (command === 'decisions') decide(args[0]);
  else if (command === 'store') store(args);
  else if (command === 'reuse') reuseSources(args);
  else if (command === 'races') raceFacts();
  else if (command === 'drivers') driverContexts({ at, json, save, snapshot, pages: Object.values(statuses()).filter(r => r.url && r.text_chars >= 200).map(r => r.url) });
  else if (command === 'matrix' || command === 'batch') { const rows = command === 'matrix' && args[0] === 'constructors' ? constructorMatrix() : command === 'matrix' && args[0] === 'seasons' ? seasonMatrix() : command === 'matrix' && args[0] === 'races' ? raceMatrix() : command === 'matrix' && args[0] === 'drivers' ? driverMatrix() : command === 'matrix' ? matrix().map(r => ({ ...r, status: r.structural_check === 'passed' && r.claim_check === 'all_supported' && r.sensitive_check.split('/')[0] === r.sensitive_check.split('/')[1] ? 'EDITORIAL_READY' : 'blocked' })) : constructorRows().map(r => r.row); console.log([Object.keys(rows[0]).join(','), ...rows.map(r => Object.values(r).join(','))].join('\n')); }
  else { console.error('see the header for commands'); process.exitCode = 2; }
}
