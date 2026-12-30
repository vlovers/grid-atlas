/**
 * What the archive already holds about one driver, before anybody writes: pages mainly about the driver, checked sentences
 * of the race, season and constructor articles that name them (with the passages these rest on), and the older research drafts.
 *
 *   drivers context            .grid-atlas/drivers/context/<id>.json for all drivers, from stored pages only
 *
 * None of it is proof of itself: a writer cites the passage, and a checker reads the passage.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sourceId } from '../packages/editorial-evidence/src/index.ts';

export const DRIVER_FACTS = 'docs/editorial/drivers/archive/f1db-v2026.23.0-driver-facts.json', CONTEXT = '.grid-atlas/drivers/context/';
export const DRIVER_TIERS = 'docs/editorial/drivers/tiers.json', DRIVER_GUIDE = { S: 1500, A: 800, B: 300, C: 80 };
const FACTORY = ['race', 'season', 'constructor'];
const escaped = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const slug = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/ø/g, 'o').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Tables, databases of results and pages of other people are no biography. */
const NOT_ABOUT = /wikipedia|wikimedia|github\.com|fandom|racedatahub|lapledger|\/results?[/.]|race-results/;

export function driverContexts({ at, json, save, snapshot, pages }) {
  const facts = json(DRIVER_FACTS).drivers, ids = Object.keys(facts), makes = new Set(Object.values(json('docs/editorial/constructors/archive/f1db-v2026.23.0-constructor-facts.json').constructors).map(c => c.name));
  const own = new Map(ids.map(id => [id, new Set()])), known = new Map(ids.map(id => [id, []])), drafts = new Map();
  const mapped = existsSync(at('.grid-atlas/driver-sources.json')) ? json('.grid-atlas/driver-sources.json') : {};
  for (const [id, urls] of Object.entries(mapped)) urls.forEach(u => own.get(id)?.add(u));
  // A page is about a driver when its address carries the full name.
  const byName = new Map(ids.flatMap(id => [[id, id], [slug(facts[id].name), id]])), longest = Math.max(...[...byName.keys()].map(k => k.split('-').length));
  for (const url of pages) { if (NOT_ABOUT.test(url)) continue; let path; try { path = decodeURIComponent(new URL(url).pathname).toLowerCase(); } catch { continue; }
    for (const part of path.split('/')) { const w = slug(part.replace(/\.(html?|aspx|php)$/, '')).split('-'); for (let i = 0; i < w.length; i++) for (let n = 2; n <= longest && i + n <= w.length; n++) { const id = byName.get(w.slice(i, i + n).join('-')); if (id) own.get(id).add(url); } } }
  // The richest older draft of each driver, sentence by sentence as it stood, with its addresses.
  const walk = dir => existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.json') ? [join(dir, e.name)] : []) : [], found = new Map();
  for (const f of ['drivers', 'dossiers', 'pilots', 'biography-expansion-batch-2/dossiers'].flatMap(d => walk(at(`docs/editorial/${d}`)))) { const d = JSON.parse(readFileSync(f, 'utf8')); if (!d.driver_id || !d.claims?.length || !d.locale) continue;
    const k = `${d.driver_id} ${d.locale}`; if (JSON.stringify(d.claims).length > JSON.stringify(found.get(k)?.claims ?? '').length) found.set(k, d); }
  for (const id of ids) { const en = found.get(`${id} en`), uk = found.get(`${id} uk`); if (!en) continue; const src = new Map(en.sources.map(s => [s.source_id, s.source_url]));
    for (const u of src.values()) if (/^https:/.test(u) && !NOT_ABOUT.test(u)) own.get(id).add(u);
    drafts.set(id, en.claims.map((c, i) => ({ en: c.statement, uk: uk?.claims.find(x => x.claim_id === c.claim_id)?.statement ?? uk?.claims[i]?.statement ?? '', urls: (c.evidence ?? []).map(e => src.get(e.source_id)).filter(u => u && !/github\.com/.test(u)) }))); }
  // Checked sentences. A surname alone counts only where nobody else, and no team, of that race or season bears it.
  const byLabel = new Map(ids.map(id => [facts[id].name, id])), entered = new Map(), years = new Map();
  for (const id of ids) for (const r of facts[id].races) { for (const [m, k] of [[entered, r], [years, r.slice(0, 4)]]) { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(id); } }
  for (const kind of FACTORY) { const dir = `docs/editorial/${kind}s/dossiers/`; for (const f of readdirSync(at(dir))) { const vf = `docs/editorial/fact-store/verdicts/${kind}/${f}`; if (!existsSync(at(vf))) continue;
    const id0 = f.slice(0, -5), v = Object.values(json(vf).verdicts), who = kind === 'race' ? entered.get(id0) : kind === 'season' ? years.get(id0) : null, group = [...(who ?? byLabel.values())], last = Map.groupBy(group, id => facts[id].last_name);
    const uk = new Map(json(dir + f).sections.flatMap(s => s.sentences).map(x => [x.en, x.uk])), tests = group.map(id => { const l = facts[id].last_name, alone = who && last.get(l).length === 1 && !makes.has(l); return { id, re: new RegExp(`(?<![\\w-])(${escaped(facts[id].name)}${alone ? `|${escaped(l)}` : ''})(?![\\w-])`) }; });
    for (const x of v) { if (x.verdict !== 'supported' || !uk.has(x.en)) continue; const hits = tests.map(t => [t.id, x.en.search(t.re)]).filter(h => h[1] >= 0);
      for (const [id, pos] of hits) known.get(id).push({ from: `${kind}:${id0}`, en: x.en, uk: uk.get(x.en), f1db: Boolean(x.f1db), proofs: [...x.evidence ?? [], ...x.sensitive?.evidence ?? []].map(({ url, offset, length }) => ({ url, offset, length })), score: (pos < 30 ? 3 : 0) + (hits.length === 1 ? 2 : 0) + (kind === 'race' ? 0 : 1) + ((x.evidence ?? []).length ? 1 : -2) }); } } }
  mkdirSync(at(CONTEXT), { recursive: true }); const tiers = existsSync(at(DRIVER_TIERS)) ? json(DRIVER_TIERS) : {};
  // Menus, calendars and notices repeat from page to page of a site; a biography does not.
  const lines = new Map(); for (const id of ids) for (const url of own.get(id)) for (const l of new Set((snapshot(url) ?? '').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x.length > 15))) { const k = `${new URL(url).hostname} ${l}`; lines.set(k, (lines.get(k) ?? 0) + 1); }
  const boiler = [...lines].filter(([, n]) => n >= 5).map(([k]) => k); save('.grid-atlas/drivers/boiler.json', boiler); const shared = new Set(boiler), tally = {};
  for (const id of ids) { const tier = tiers[id]?.tier ?? 'C', cap = { S: 45, A: 30, B: 24, C: 12 }[tier], perRace = new Map(), perYear = new Map(), urls = new Set(), take = [];
    for (const k of known.get(id).sort((a, b) => b.score - a.score)) { const y = k.from.split(':')[1].slice(0, 4), fresh = k.proofs.filter(p => !own.get(id).has(p.url) && !urls.has(p.url)).map(p => p.url);
      if (take.length >= cap || (perRace.get(k.from) ?? 0) >= 2 || (perYear.get(y) ?? 0) >= 7 || urls.size + new Set(fresh).size > 28) continue; take.push(k); fresh.forEach(u => urls.add(u)); perRace.set(k.from, (perRace.get(k.from) ?? 0) + 1); perYear.set(y, (perYear.get(y) ?? 0) + 1); }
    take.sort((a, b) => a.from.split(':')[1].localeCompare(b.from.split(':')[1]));
    const text = url => (snapshot(url) ?? '').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x.length >= 40 && !shared.has(`${new URL(url).hostname} ${x}`)).join(' ').length;
    const seen = new Set(), rank = u => /motorsportmagazine/.test(u) ? 0 : /grandprix\.com|formula1\.com/.test(u) ? 1 : /formulaonehistory/.test(u) ? 3 : 2, mine = [...own.get(id)].map(url => ({ url, chars: text(url) })).filter(x => x.chars > 350 && !seen.has(sourceId(x.url)) && seen.add(sourceId(x.url))).sort((a, b) => rank(a.url) - rank(b.url) || b.chars - a.chars).slice(0, 18);
    writeFileSync(at(`${CONTEXT}${id}.json`), `${JSON.stringify({ tier, own: mine, known: take.map(({ from, en, uk, f1db, proofs }) => ({ from, en, uk, f1db, proofs })), known_total: known.get(id).length, drafts: drafts.get(id) ?? [] }, null, 1)}\n`);
    const t = tally[tier] ??= { drivers: 0, with_page: 0, two_pages: 0, chars: 0, known: 0, drafts: 0 }; t.drivers++; t.with_page += mine.length > 0; t.two_pages += mine.length > 1; t.chars += mine.reduce((n, x) => n + x.chars, 0); t.known += take.length; t.drafts += drafts.has(id); }
  console.log(JSON.stringify(tally));
}
