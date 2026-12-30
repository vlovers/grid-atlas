/**
 * Constructor and season side of content-factory.mjs. Same rules as for circuits, but each source sentence has a number,
 * so writer and checker name their evidence (`a12`) instead of reading or quoting pages again.
 *
 *   pack <id>...       facts, current text and numbered source sentences for a writer
 *   build <file>       writer's answer → docs/editorial/constructors/dossiers/<id>.json, evidence kept for the checker
 *   morepack <pack> <id>...  numbered current text and only the source sentences missing from an earlier pack
 *   extend <file>      sentences to insert (`> 3.4` = after sentence 4 of section 3) → the same dossier
 *   checkpack <id>...  every sentence without a verdict and only the evidence it names
 *   accept <file> <checker>  checker's answer → corrections and verdicts
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { missingTokens, normalizeWhitespace, sourceId } from '../packages/editorial-evidence/src/index.ts';
import { sha256 } from '../packages/editorial-policy/src/index.ts';
import { needsSecondCheck } from './content-factory-sensitive.mjs';

const SPLIT = /(?<=[.!?»”"])\s+(?=[A-ZÀ-ÝА-ЯҐЄІЇ«“"0-9])/;
/** Only silences false hints when an English sentence rests on a French source. */
const FRENCH = { janvier: 'January', février: 'February', mars: 'March', avril: 'April', mai: 'May', juin: 'June', juillet: 'July', août: 'August', septembre: 'September', octobre: 'October', novembre: 'November', décembre: 'December', belgique: 'Belgium', allemagne: 'Germany', italie: 'Italy', espagne: 'Spain', autriche: 'Austria', suisse: 'Switzerland', suède: 'Sweden', brésil: 'Brazil', argentine: 'Argentina', mexique: 'Mexico', japon: 'Japan', hongrie: 'Hungary', afrique: 'Africa African', bretagne: 'Britain British', angleterre: 'England', silverstone: 'British', 'etats': 'United States', états: 'United States', londres: 'London', europe: 'European', pays: 'Netherlands Dutch', turin: 'Turin', australie: 'Australia Australian', malaisie: 'Malaysia', portugal: 'Portuguese' };
/** Teasers and notices around an article. They keep their number, so the references of the text do not move. */
const FURNITURE = /^READ MORE|optional analytics|decline analytics|AdSense|^Betting |in 2026\b|Haas F1|works team, but its first season|went freelance|joined Motoring News|joined Motor Sport/i;
const list = xs => xs.join(', ');
/** One letter a source; `R7` is kept for round 7 of the season, so a sentence can be found again when that Grand Prix gets its own story. */
const LETTER = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQSTUVWXYZ', cited = r => r !== 'f1db' && !/^R\d+$/.test(r), roundsOf = ref => [...new Set(ref.filter(r => /^R\d+$/.test(r)).map(r => +r.slice(1)))];

export function constructorTools({ at, json, save, snapshot, names, articles, kind = 'constructor', sourcesFile = `.grid-atlas/${kind}-sources.json`, context }) {
  const BASE = kind === 'corner' ? 'docs/editorial/circuit-corners/' : `docs/editorial/${kind}s/`, DOSSIERS = `${BASE}dossiers/`, VERDICTS = `docs/editorial/fact-store/verdicts/${kind}/`, REFS = `.grid-atlas/${kind}-refs/`, LETTERS = `.grid-atlas/${kind}-letters/`, ID = `${kind}_id`;
  // races before 2026 rest on the release the site is pinned to
  const facts = Object.assign({}, ...(kind === 'race' ? ['v2026.17.0', 'v2026.23.0'] : kind === 'corner' ? ['v2026.17.0'] : ['v2026.23.0']).map(v => json(`${BASE}archive/f1db-${v}-${kind}-facts.json`)[`${kind}s`]));
  // The season of 2026 is complete only in the later release; everything else rests on the release the site serves.
  const release = id => kind === 'driver' || (kind !== 'constructor' && kind !== 'corner' && +id.slice(0, 4) >= 2026) ? 'v2026.23.0' : 'v2026.17.0';
  const extra = existsSync(at(sourcesFile)) ? json(sourcesFile) : {}, reused = kind === 'season' && existsSync(at('.grid-atlas/season-reuse.json')) ? json('.grid-atlas/season-reuse.json') : {};
  const keyOf = s => sha256(`${s.en}\n${s.uk}`).slice(0, 16);
  const dossier = id => existsSync(at(`${DOSSIERS}${id}.json`)) ? json(`${DOSSIERS}${id}.json`) : null;
  const verdicts = id => existsSync(at(`${VERDICTS}${id}.json`)) ? json(`${VERDICTS}${id}.json`).verdicts : {};
  const refs = id => existsSync(at(`${REFS}${id}.json`)) ? json(`${REFS}${id}.json`) : {};

  function factLines(id) {
    if (kind !== 'constructor') return facts[id].lines.join('\n');
    const f = facts[id], active = f.last?.startsWith('2026');
    const years = Object.entries(f.years).map(([y, r]) => `${y}: ${[r.entrants && `entrant ${list(r.entrants.slice(0, 4))}`, r.chassis && `chassis ${list(r.chassis)}`, r.engines && `engine ${list(r.engines)}`, r.drivers && `drivers ${list(r.drivers.slice(0, 6))}`, r.standing && `championship ${list(r.standing)}`].filter(Boolean).join('; ')}`);
    return [`F1DB: ${f.name} (${f.full_name}), ${f.country}; entries ${f.entries}, starts ${f.starts}, wins ${f.wins}, podiums ${f.podiums}, poles ${f.poles}, points ${f.points}${f.titles.length ? `, constructors' titles ${list(f.titles)}` : ''}${active ? ' (still racing: do not use totals)' : ''}`,
      `first ${f.first}; last ${f.last}`, f.win_list.length && `wins: ${f.win_list.join('; ')}`, f.best_results.length && `best: ${f.best_results.join('; ')}`, f.poles_list.length && `poles: ${f.poles_list.join('; ')}`,
      f.chronology.length && `F1DB display grouping, NOT proof of succession: ${f.chronology.join('; ')}`, ...years].filter(Boolean).join('\n');
  }

  /**
   * One race: its own pages up to a share for its tier, and from every other page only the lines about this Grand Prix
   * and the passages behind the checked season sentences. Hidden lines keep their numbers and may still be cited.
   */
  function raceEvidence(id) {
    const file = `${LETTERS}${id}.json`, known = existsSync(at(file)) ? json(file) : [], { tier, near, proofs, angle } = context(id), own = extra[id] ?? [];
    const urls = [...new Set([...known, ...own, ...near, ...(dossier(id)?.sections.flatMap(s => s.sources.map(x => x.url)) ?? [])])].filter(u => known.includes(u) || (u.startsWith('https:') && !/wikipedia\.org|github\.com/.test(u) && snapshot(u))).slice(0, LETTER.length);
    if (urls.length > known.length) save(file, urls);
    // The own pages share one budget: what a short page leaves goes to the next. A long page gives its opening and the lines nearest to the scout's angle.
    const weight = u => /motorsportmagazine\.com\/archive\/article\/[a-z]+-(\d{4})/.exec(u)?.[1] === id.slice(0, 4) ? 2.5 : 1; // a report written at the time
    let purse = { A: 34000, B: 20000, C: 9000 }[tier], left = own.filter(u => urls.includes(u)).reduce((n, u) => n + weight(u), 0);
    const words = [...new Set((angle ?? '').match(/[A-ZÀ-Ý][\p{L}'-]{3,}|\p{L}{6,}|\d{2,}/gu) ?? [])].map(w => w.toLowerCase().slice(0, 7)), about = new RegExp(`\\b(${facts[id].terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i'), seen = new Set(); let rest = { A: 7000, B: 3000, C: 1500 }[tier];
    return urls.flatMap((url, at0) => { const raw = snapshot(url); if (!raw || seen.has(sourceId(url))) return []; seen.add(sourceId(url));
      const text = normalizeWhitespace(raw), marks = proofs.filter(e => e.url === url), mine = own.includes(url), rows = []; let count = 0, last = -9, offset = 0;
      for (const line of raw.split('\n').map(normalizeWhitespace).filter(l => l.length >= 40 && !/cookie|newsletter|subscribe|copyright|^READ MORE|AdSense|^Betting /i.test(l))) for (const s of line.split(SPLIT)) { if (s.length <= 15) continue; count++;
        const from = text.indexOf(s, offset); if (from >= 0) offset = from; if (about.test(s)) last = count;
        const junk = /optional analytics|privacy choices|Amazon Associate|gift guide|Shopping for an F1|The Official History: Revised/i.test(s), low = s.toLowerCase();
        rows.push({ n: `${LETTER[at0]}${count}`, text: s, from, off: true, junk, proof: from >= 0 && marks.some(e => e.offset < from + s.length && e.offset + e.length > from), near: count - last <= 1, hits: words.filter(w => low.includes(w)).length }); }
      const share = mine ? purse * weight(url) / left : 0; let size = 0; const take = r => { if (r.off && !r.junk) { r.off = false; size += r.text.length; } };
      rows.filter(r => r.proof).forEach(take);
      if (mine) { const whole = rows.reduce((n, r) => n + (r.junk ? 0 : r.text.length), 0);
        if (whole <= share) rows.forEach(take); else { for (const r of rows) { if (size > share * 0.3) break; take(r); }
          const rank = rows.map((r, i) => ({ i, s: r.hits * 2 + (rows[i - 1]?.hits ?? 0) + (rows[i + 1]?.hits ?? 0) + (r.near ? 1 : 0) })).filter(x => x.s > 1).sort((a, b) => b.s - a.s || a.i - b.i);
          for (const { i } of rank) { if (size > share) break; [i - 1, i, i + 1].forEach(k => rows[k] && take(rows[k])); }
          // A race report tells practice first: what is left of the budget goes to its second half, the race itself.
          for (const r of [...rows.slice(Math.floor(rows.length / 2)), ...rows]) { if (size > share) break; take(r); } }
        purse -= size; left -= weight(url); }
      else for (const r of rows) if (r.near && r.off && r.text.length <= rest) { take(r); rest -= r.text.length; }
      return rows.length ? [{ url, letter: LETTER[at0], rows }] : []; });
  }

  /** Corners: long pages about a whole race or lap; only what stands around the scouted quotes and checked race sentences is shown. */
  function cornerEvidence(id) {
    const file = `${LETTERS}${id}.json`, known = existsSync(at(file)) ? json(file) : [], { marks } = context(id);
    const urls = [...new Set([...known, ...(extra[id] ?? []), ...marks.map(m => m.url)])].filter(u => known.includes(u) || (!/wikipedia\.org|github\.com/.test(u) && snapshot(u)));
    if (urls.length > LETTER.length) throw new Error(`${id}: ${urls.length} sources, ${LETTER.length} letters`);
    if (urls.length > known.length) save(file, urls);
    return urls.flatMap((url, i) => { const raw = snapshot(url); if (!raw) return [];
      const text = normalizeWhitespace(raw), mine = marks.filter(m => m.url === url).map(m => m.quote ? { offset: text.indexOf(normalizeWhitespace(m.quote)), length: normalizeWhitespace(m.quote).length } : m).filter(m => m.offset >= 0), rows = []; let offset = 0;
      for (const line of raw.split('\n').map(normalizeWhitespace)) for (const s of line.split(SPLIT)) { if (s.length <= 15) continue; const from = text.indexOf(s, offset); if (from >= 0) offset = from;
        rows.push({ n: `${LETTER[i]}${rows.length + 1}`, text: s, off: true, hit: from >= 0 && mine.some(m => m.offset < from + s.length && m.offset + m.length > from) }); }
      rows.forEach((r, k) => { if (r.hit) [k - 1, k, k + 1].forEach(j => { if (rows[j]) rows[j].off = false; }); });
      return rows.length ? [{ url, letter: LETTER[i], rows }] : []; });
  }

  /** A driver: the pages about them, without the menus their site repeats, and from every other page only what checked sentences rest on. */
  function driverEvidence(id) {
    const file = `${LETTERS}${id}.json`, known = existsSync(at(file)) ? json(file) : [], c = context(id), own = new Set(c.own.map(x => x.url)), marks = c.known.flatMap(k => k.proofs);
    const urls = [...new Set([...known, ...own, ...marks.map(m => m.url)])].filter(u => known.includes(u) || snapshot(u)).slice(0, LETTER.length); if (urls.length > known.length) save(file, urls);
    const shared = context.boiler; let left = own.size, purse = { S: 62000, A: 40000, B: 24000, C: 14000 }[c.tier];
    return urls.flatMap((url, i) => { const raw = snapshot(url); if (!raw) return []; const text = normalizeWhitespace(raw), host = new URL(url).hostname, mine = marks.filter(m => m.url === url), rows = []; let offset = 0, size = 0; const share = own.has(url) ? purse / left : 0;
      for (const line of raw.split('\n').map(normalizeWhitespace)) for (const s of line.split(SPLIT)) { if (s.length <= 15) continue; const from = text.indexOf(s, offset); if (from >= 0) offset = from;
        const hit = from >= 0 && mine.some(m => m.offset < from + s.length && m.offset + m.length > from), prose = own.has(url) && line.length >= 40 && !shared.has(`${host} ${line}`) && size < share; if (prose) size += s.length;
        rows.push({ n: `${LETTER[i]}${rows.length + 1}`, text: s, off: !hit && !prose, from }); }
      if (own.has(url)) { purse -= size; left--; } return rows.length ? [{ url, letter: LETTER[i], rows }] : []; });
  }

  /** Numbered sentences of every readable source: a1.. for the first, b1.. for the second. */
  function evidence(id, cap = Infinity) {
    if (kind === 'race') return raceEvidence(id);
    if (kind === 'corner') return cornerEvidence(id);
    if (kind === 'driver') return driverEvidence(id);
    // Letters are kept per constructor and only ever appended to, so a reference never changes its meaning.
    const file = `${LETTERS}${id}.json`, known = existsSync(at(file)) ? json(file) : [];
    const reuse = (reused[id] ?? []).filter(u => !(extra[id] ?? []).includes(u)), urls = [...new Set([...known, ...articles.get(id).sections.flatMap(s => s.sources.map(x => x.url)), ...(extra[id] ?? []), ...reuse, ...(dossier(id)?.sections.flatMap(s => s.sources.map(x => x.url)) ?? [])])].filter(u => known.includes(u) || (!/wikipedia\.org|github\.com/.test(u) && snapshot(u)));
    if (urls.length > known.length) save(file, urls);
    const seen = new Set(), out = []; let left = cap;
    for (const url of urls) {
      const raw = snapshot(url); if (!raw || seen.has(sourceId(url))) continue; seen.add(sourceId(url));
      const letter = LETTER[urls.indexOf(url)], rows = [], near = reuse.includes(url) && !url.includes(id); let size = 0, count = 0, last = -9;
      if (!letter) throw new Error(`${id}: too many sources`);
      // The cap is for the whole constructor: what a short page leaves over goes to the next one. Numbers do not depend on it.
      const share = left / (urls.length - urls.indexOf(url));
      for (const line of raw.split('\n').map(normalizeWhitespace).filter(l => l.length >= 60 && !/cookie|newsletter|subscribe|copyright|A B C D E F G H|site amateur|amateur site|Formula One Group|propriété exclusive|exclusive property|Toute utilisation|Any use on another/i.test(l)))
        for (const text of line.split(SPLIT)) if (text.length > 15 && size < share) { count++; if (kind === 'season' && FURNITURE.test(text)) continue;
        // A page found through other articles is long and mostly about other years: show the lines about this one.
        if (near && text.includes(id)) last = count; const off = near && count - last > 2; rows.push({ n: `${letter}${count}`, text, off }); if (!off) size += text.length; }
      // Some builders have only a data card on the page: founder, first race, grid, laps.
      if (!rows.length && url.includes('statsf1.com')) for (const re of [/(?:Founder|Fondateur|Nation) : .*?(?=(?:Never ranked|Ranked in|Jamais classé|Classement en|Classé))/, /[\d ]+(?:laps raced|tours parcourus)/]) { const m = normalizeWhitespace(raw).match(re)?.[0].trim(); if (m && m.length < 400) rows.push({ n: `${letter}${rows.length + 1}`, text: m }); }
      left -= size; if (rows.length) out.push({ url, letter, rows });
    }
    return out;
  }

  /** What the season article and other articles already say about this race, with the passage numbers they rest on. */
  function already(id, pages) {
    const codes = proofs => [...new Set(proofs.flatMap(e => pages.find(p => p.url === e.url)?.rows.filter(r => r.from < e.offset + e.length && r.from + r.text.length > e.offset).map(r => r.n) ?? []))];
    return [...context(id).season.map(s => `SEASON ${s.en} || ${s.uk} [${[...codes(s.proofs), ...(s.f1db ? ['f1db'] : [])].join(' ')}]`), ...context(id).elsewhere.map(f => `KNOWN ${f.en} (${[...new Set(f.urls.flatMap(u => pages.find(p => p.url === u)?.letter ?? []))].join(' ')})`)];
  }

  /** The approved Ukrainian spelling of everybody in the race, so that a writer looks nothing up. */
  const slug = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/ø/g, 'o').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const ukNames = id => { const g = json('docs/editorial/names/uk-name-glossary.json'), f = facts[id], found = f.drivers.map(d => [d, g.drivers[slug(d)]]).filter(x => x[1]); return `UK NAMES ${[...found.map(([d, u]) => `${d} = ${u}`), g.circuits[f.circuit] && `${f.circuit} = ${g.circuits[f.circuit]}`].filter(Boolean).join('; ')}`; };

  /** Spellings that the pages of this pack will need, so that a writer looks up only what is missing. */
  function driverNames(id, text) {
    const g = json('docs/editorial/names/uk-name-glossary.json'), en = i => facts[i]?.name ?? i.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' '), hit = n => text.includes(n) || (n.includes(' ') && n.split(' ').at(-1).length > 5 && text.includes(n.split(' ').at(-1)));
    const all = [...Object.entries(g.drivers).map(([i, u]) => [en(i), u]), ...Object.entries(g.people), ...Object.entries(g.circuits).map(([i, u]) => [en(i), u])].filter(([n]) => n !== facts[id].name && hit(n)).map(([n, u]) => `${n} = ${u}`);
    return [`UK NAME of the driver: ${g.drivers[id] ?? 'none yet; transcribe by the practical rules of the driver’s own language and say so in a ! line'}`, `UK NAMES ${all.join('; ')}`];
  }

  function pack(id, cap) {
    if (kind === 'driver') { const c = context(id), pages = evidence(id), codes = proofs => [...new Set(proofs.flatMap(e => pages.find(p => p.url === e.url)?.rows.filter(r => r.from < e.offset + e.length && r.from + r.text.length > e.offset).map(r => r.n) ?? []))], letters = urls => [...new Set(urls.flatMap(u => pages.find(p => p.url === u)?.letter ?? []))].join(' ');
      const sources = pages.flatMap(s => { const rows = s.rows.filter(r => !r.off); return rows.length ? [`SOURCE ${s.letter} ${s.url}`, ...rows.map(r => `${r.n} ${r.text}`)] : []; });
      return [`@${id} tier ${c.tier}`, factLines(id), ...driverNames(id, `${sources.join('\n')}\n${factLines(id)}`), ...c.drafts.map(d => `DRAFT ${d.en} || ${d.uk} (${letters(d.urls)})`), ...c.known.map(k => `KNOWN ${k.from} ${k.en} [${[...codes(k.proofs), ...(k.f1db ? ['f1db'] : [])].join(' ')}]`), ...sources].join('\n'); }
    if (kind === 'race') { const pages = evidence(id), c = context(id); return [`@${id} tier ${c.tier}`, factLines(id), c.angle && `ANGLE ${c.angle}`, ukNames(id), ...already(id, pages), ...pages.flatMap(s => { const rows = s.rows.filter(r => !r.off); return rows.length ? [`SOURCE ${s.letter} ${s.url}`, ...rows.map(r => `${r.n} ${r.text}`)] : []; })].filter(Boolean).join('\n'); }
    if (kind === 'corner') return [`@${id}`, factLines(id), ...context(id).known, ...evidence(id).flatMap(x => { const rows = x.rows.filter(r => !r.off); return rows.length ? [`SOURCE ${x.letter} ${x.url}`, ...rows.map(r => `${r.n} ${r.text}`)] : []; })].join('\n');
    const a = articles.get(id), d = dossier(id), used = names.filter(n => (facts[id].drivers ?? Object.values(facts[id].years).flatMap(y => y.drivers ?? [])).some(x => n.en.includes(x.split(' ').at(-1))));
    return [`@${id}`, factLines(id), used.length && `UK names: ${list(used.map(n => n.uk))}`,
      ...(d ? d.sections.flatMap(s => [`NOW # ${s.title.en} | ${s.title.uk}`, ...s.sentences.map(x => `NOW ${x.en} || ${x.uk}`)]) : a.sections.flatMap(s => [`NOW EN: ${s.body.en}`, `NOW UK: ${s.body.uk}`])), `LIMITS: ${a.research_limitations}`,
      ...evidence(id, cap).flatMap(s => { const rows = s.rows.filter(r => !r.off); return rows.length ? [`SOURCE ${s.letter} ${s.url}`, ...rows.map(r => `${r.n} ${r.text}`)] : []; })].filter(Boolean).join('\n');
  }

  const line = text => { const m = text.match(/^(.*?)\s*\|\|\s*(.*?)\s*\[([A-Za-z0-9 ,]+)\]\s*$/); if (!m) throw new Error(`cannot read: ${text.slice(0, 120)}`); return { en: m[1].trim(), uk: m[2].trim(), ref: m[3].split(/[ ,]+/).filter(Boolean) }; };
  /** The ingest's rule: a figure in one language may be a word in the other (`1.5-litre`, `півторалітровий`). */
  const spelled = ({ en, uk }) => { const words = json('docs/editorial/names/number-words.json'), parts = t => new Set(digits(t).match(/\d+/g) ?? []), a = parts(en), b = parts(uk);
    return [...a].every(n => b.has(n) || (words[n] && new RegExp(words[n], 'i').test(uk))) && [...b].every(n => a.has(n) || (words[n] && new RegExp(words[n], 'i').test(en))); };
  const digits = s => String((s.replace(/Formula (?:1|One|2|Two|3|Three)(?!\d)|Формул[а-яіїє]+[- ][123](?!\d)|\bF[123]\b/g, '').replace(/(?<=\d)[,.\s\u00a0](?=\d{3}(?!\d))/g, '').match(/\d+(?:[.,]\d+)?/g) ?? []).map(n => n.replace(',', '.')).sort());
  const publisher = url => { const h = new URL(url).hostname.replace(/^www\./, ''); return { 'statsf1.com': 'STATS F1', 'grandprix.com': 'GrandPrix.com', 'oldracingcars.com': 'OldRacingCars.com', 'motorsportmagazine.com': 'Motor Sport Magazine', 'formula1.com': 'Formula1.com' }[h] ?? h; };

  /** Turns evidence numbers into a locator and a hash; the third-party text itself is never stored in the repository. */
  function locate(id, s) {
    const all = new Map(evidence(id).flatMap(x => x.rows.map(r => [r.n, { url: x.url, text: r.text }]))), found = s.ref.filter(cited).map(r => { if (!all.has(r)) throw new Error(`${id}: no passage ${r}: ${s.en.slice(0, 60)}`); return { ref: r, ...all.get(r) }; });
    return { passages: found, evidence: found.map(p => { const offset = normalizeWhitespace(snapshot(p.url)).indexOf(p.text); if (offset < 0) throw new Error(`${id}: passage ${p.ref} moved`); return { url: p.url, offset, length: p.text.length, sha256: sha256(p.text) }; }), f1db: s.ref.includes('f1db') };
  }
  const warn = (id, s, found) => { const lost = missingTokens(s.en, [...found.passages.map(p => p.text.replace(/[a-zéûô]{3,}/gi, w => `${w} ${FRENCH[w.toLowerCase()] ?? ''}`)), factLines(id).replace(/-/g, ' '), 'Second World War Formula European French Italian British German American Nürburgring'].join('\n')); return [lost.length && `not in evidence: ${list(lost)}`, ...spelling(s.uk), digits(s.en) !== digits(s.uk) && `EN/UK numbers ${digits(s.en)} / ${digits(s.uk)}`].filter(Boolean).join('; '); };

  /** Declined forms of a spelling that the registry keeps for search only. */
  const wrong = kind === 'constructor' ? [] : json('docs/editorial/names/uk-name-registry.json').entries.flatMap(e => e.aliases.filter(a => a.length > 5).map(a => ({ stem: a.replace(/[аеєиіїйоуюяь]$/, ''), right: e.uk })));
  const spelling = uk => wrong.filter(w => (uk.match(new RegExp(`(?<![а-яіїєґ])${w.stem}[а-яіїєґ']{0,4}(?![а-яіїєґ])`, 'gi')) ?? []).some(m => !w.right.split(' ').some(r => m.startsWith(r.replace(/[аеєиіїйоуюяь]$/, ''))))).map(w => `name: ${w.stem}… → ${w.right}`);

  function store(id, sections, old, today) {
    const accessed = new Map(articles.get(id).sections.flatMap(s => s.sources.map(x => [x.url, x])));
    // A section that rests on results alone names the archive release itself as its source.
    const archiveRow = { url: `https://github.com/f1db/f1db/releases/tag/${release(id)}`, title: `F1DB ${release(id)}`, publisher: 'F1DB', locator: `Race results and entries: ${id}`, accessed_on: today };
    const cite = found => found.length ? found : [archiveRow];
    save(`${DOSSIERS}${id}.json`, { [ID]: id, written_on: today, writer: 'AI writer; every sentence is checked by a separate AI checker, not by a person',
      sections: sections.map(s => ({ title: s.title, sentences: s.sentences.map(({ en, uk, ref, rounds }) => { const at = ref ? roundsOf(ref) : rounds ?? []; for (const n of at) if (!facts[id].lines?.some(l => l.startsWith(`R${n} `))) throw new Error(`${id}: no round ${n}`); return { en, uk, ...(at.length ? { rounds: at } : {}) }; }), sources: cite(s.sources ?? [...new Set(s.sentences.flatMap(x => locate(id, x).evidence.map(e => e.url)))].map(url => ({ url, title: accessed.get(url)?.title ?? `${facts[id].name}: ${publisher(url)}`, publisher: publisher(url), locator: accessed.get(url)?.locator ?? kind !== 'constructor' ? 'Article text' : 'Constructor history text', accessed_on: today }))) })),
      research_limitations: old.limitations || articles.get(id).research_limitations, open_questions: old.questions });
  }

  function build(file, today) {
    let id, sections, notes; const done = [], flush = () => { if (!id) return;
      for (const s of sections) if (!s.sentences.some(x => x.ref.some(cited))) throw new Error(`${id}: section "${s.title.en}" has no published source`);
      store(id, sections, notes, today); save(`${REFS}${id}.json`, Object.fromEntries(sections.flatMap(s => s.sentences.map(x => [keyOf(x), x.ref]))));
      const all = sections.flatMap(s => s.sentences), count = k => all.reduce((n, x) => n + x[k].split(/\s+/).length, 0); done.push(`${id} ${sections.length}s ${all.length} sentences en ${count('en')} uk ${count('uk')}`); };
    for (const raw of readFileSync(file, 'utf8').split('\n')) { const l = raw.trim(); if (!l) continue;
      if (l[0] === '@') { flush(); id = l.slice(1).trim(); if (!facts[id]) throw new Error(`unknown ${id}`); sections = []; notes = { limitations: '', questions: [] }; }
      else if (l[0] === '#') { const [en, uk] = l.replace(/^#+/, '').split('|').map(x => x.trim()); if (!uk) throw new Error(`${id}: title ${l}`); sections.push({ title: { en, uk }, sentences: [] }); }
      else if (l[0] === '?') notes.questions.push(l.slice(1).trim()); else if (l[0] === '!') notes.limitations = `${notes.limitations} ${l.slice(1).trim()}`.trim();
      else { const s = line(l); if (kind === 'race' && (s.en.match(/[.!?]["”]? (?=[A-Z“"])/g) ?? []).length > 1) console.log(`${id}: several sentences in one line: ${s.en.slice(0, 60)}`); sections.at(-1).sentences.push(s); const w = warn(id, s, locate(id, s)); if (w) console.log(`${id}: ${w} — ${s.en.slice(0, 70)}`); } }
    flush(); console.log(done.join('\n'));
  }

  function morepack(id, seen) {
    const known = new Set(), d = dossier(id); let cur;
    for (const l of seen.split('\n')) { if (l[0] === '@') cur = l.slice(1); else if (cur === id) { const n = l.match(/^([A-QS-Za-z]\d+) /)?.[1]; if (n) known.add(n); } }
    return [`@${id}`, factLines(id), ...d.sections.flatMap((s, i) => [`${i + 1} # ${s.title.en} | ${s.title.uk}`, ...s.sentences.map((x, j) => `${i + 1}.${j + 1} ${x.en}`)]),
      ...evidence(id).flatMap(s => { const rows = s.rows.filter(r => !known.has(r.n)); return rows.length ? [`SOURCE ${s.letter} ${s.url}`, ...rows.map(r => `${r.n} ${r.text}`)] : []; })].join('\n');
  }

  function extend(file) {
    const jobs = new Map(); let id, spot;
    for (const raw of readFileSync(file, 'utf8').split('\n')) { const l = raw.trim(); if (!l) continue;
      if (l[0] === '@') { id = l.slice(1).trim(); jobs.set(id, []); spot = null; } else if (l[0] === '>') { const [a, b] = l.slice(1).trim().split('.').map(Number); spot = { section: a, after: b ?? null, title: null, sentences: [] }; jobs.get(id).push(spot); }
      else if (l[0] === '#') { const [en, uk] = l.replace(/^#+/, '').split('|').map(x => x.trim()); spot.title = { en, uk }; } else if (l[0] === '?' || l[0] === '!') continue; else spot.sentences.push(line(l)); }
    for (const [cid, spots] of jobs) { const d = dossier(cid), r = refs(cid); let n = 0;
      for (const p of spots) for (const s of p.sentences) { const w = warn(cid, s, locate(cid, s)); if (w) console.log(`${cid}: ${w} — ${s.en.slice(0, 70)}`); r[keyOf(s)] = s.ref; n++; }
      // From the end, so earlier positions keep their numbers.
      for (const p of spots.sort((x, y) => y.section - x.section || (y.after ?? 1e6) - (x.after ?? 1e6))) if (p.title) d.sections.splice(p.section, 0, { title: p.title, sentences: p.sentences }); else d.sections[p.section - 1].sentences.splice(p.after ?? d.sections[p.section - 1].sentences.length, 0, ...p.sentences);
      save(`${REFS}${cid}.json`, r); store(cid, d.sections.map(s => ({ title: s.title, sentences: s.sentences.map(x => ({ en: x.en, uk: x.uk, ref: r[keyOf(x)] })) })), { limitations: d.research_limitations, questions: d.open_questions }, d.written_on);
      const count = k => d.sections.flatMap(s => s.sentences).reduce((t, x) => t + x[k].split(/\s+/).length, 0); console.log(`${cid} +${n} sentences, en ${count('en')} uk ${count('uk')}`); }
  }

  const open = id => { const known = verdicts(id); return dossier(id).sections.flatMap(s => s.sentences).filter(s => !known[keyOf(s)]); };
  function checkpack(id) {
    const r = refs(id), items = open(id).map(s => ({ ...s, ref: r[keyOf(s)] })), used = new Map(); if (!items.length) return '';
    const out = items.map((s, i) => { const found = locate(id, s); found.passages.forEach(p => used.set(p.ref, p.text)); const w = warn(id, s, found); return `[${i + 1}] ${s.en} || ${s.uk} [${s.ref.join(' ')}]${w ? `\n    ! ${w}` : ''}`; });
    return [`@${id}`, factLines(id), ...(kind === 'race' || kind === 'corner' || kind === 'driver' ? dossier(id).sections.map((s, i) => `TITLE ${i + 1} | ${s.title.en} | ${s.title.uk}`) : []), ...out, ...[...used].sort((x, y) => x[0][0].localeCompare(y[0][0]) || x[0].slice(1) - y[0].slice(1)).map(([n, t]) => `${n} ${t}`)].join('\n');
  }

  function accept(file, checker, today) {
    const jobs = new Map(); let id;
    for (const raw of readFileSync(file, 'utf8').split('\n')) { const l = raw.trim(); if (!l) continue; if (l[0] === '@') { id = l.slice(1).trim(); jobs.set(id, []); } else jobs.get(id).push(l); }
    for (const [cid, lines] of jobs) {
      const d = dossier(cid), items = open(cid), known = verdicts(cid), r = refs(cid), state = new Map(), human = new Set(), retitled = []; let fixed = 0, dropped = 0;
      const numbers = t => t.split(/[ ,]+/).filter(Boolean).flatMap(x => { const [a, b = a] = x.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
      for (const l of lines) { const [, op, rest] = l.match(/^(ok|h|fix|drop|later|title|\?)\s*(.*)$/) ?? []; if (!op) throw new Error(`${cid}: cannot read ${l}`);
        if (op === 'ok') numbers(rest).forEach(n => state.set(n, { op })); else if (op === 'h') numbers(rest).forEach(n => human.add(n)); else if (op === 'title') { const [n, en, uk] = rest.split('|').map(x => x.trim()); if (!uk || !d.sections[n - 1]) throw new Error(`${cid}: ${l}`); retitled.push([d.sections[n - 1], { en, uk }]); } else if (op === 'drop' || op === 'later') numbers(rest).forEach(n => state.set(n, { op })); // `later`: left open for another checker
        else if (op === '?') d.open_questions.push(rest); else { const [, n, text] = rest.match(/^(\d+)\s*\|\s*(.*)$/) ?? []; if (!n) throw new Error(`${cid}: ${l}`); state.set(+n, { op, s: line(text) }); } }
      const missing = items.map((_, i) => i + 1).filter(n => !state.has(n)); if (missing.length) throw new Error(`${cid}: no decision for ${missing}`);
      for (const [s, title] of retitled) s.title = title;
      const record = (s, ref, n, note) => { const found = locate(cid, { ...s, ref }); known[keyOf(s)] = { en: s.en, verdict: 'supported', evidence: found.evidence, ...(found.f1db ? { f1db: 'pinned archive row' } : {}), ...(human.has(n) || note ? { note: [note, human.has(n) && 'human_review'].filter(Boolean).join('; ') } : {}), checker, checked_on: today }; };
      items.forEach((s, i) => { const n = i + 1, x = state.get(n); if (x.op === 'later') return; const k = keyOf(s), sec = d.sections.find(q => q.sentences.some(y => keyOf(y) === k)), at0 = sec.sentences.findIndex(y => keyOf(y) === k);
        if (x.op === 'ok') record(s, r[k], n); else if (x.op === 'drop') { sec.sentences.splice(at0, 1); dropped++; }
        else { const w = warn(cid, x.s, locate(cid, x.s)); if (w) console.log(`${cid} fix ${n}: ${w} — ${x.s.en.slice(0, 80)}`); if (!x.s.ref.some(q => /^R/.test(q))) x.s.ref.push(...r[k].filter(q => /^R\d+$/.test(q))); sec.sentences[at0] = { en: x.s.en, uk: x.s.uk }; r[keyOf(x.s)] = x.s.ref; record(x.s, x.s.ref, n, 'corrected by the checker'); fixed++; } });
      d.sections = d.sections.filter(s => s.sentences.length);
      for (const s of d.sections) s.sentences.forEach(x => r[keyOf(x)] ??= []);
      store(cid, d.sections.map(s => ({ title: s.title, sentences: s.sentences.map(x => ({ ...x, ref: r[keyOf(x)] })) })), { limitations: d.research_limitations, questions: d.open_questions }, d.written_on);
      const live = new Set(d.sections.flatMap(s => s.sentences.map(keyOf))); for (const k of Object.keys(known)) if (!live.has(k)) delete known[k];
      save(`${REFS}${cid}.json`, r); save(`${VERDICTS}${cid}.json`, { [ID]: cid, note: 'AI checker, separate from the writer. Not a human review.', verdicts: known });
      console.log(JSON.stringify({ [kind]: cid, sentences: live.size, supported: Object.keys(known).length, fixed, dropped, human_review: human.size }));
    }
  }

  /** Replaces or removes sentences (`to: null`) after the sensitive check; returns old key → new key. */
  function rewrite(id, changes) {
    const d = dossier(id), r = refs(id), moved = new Map();
    for (const { key, to } of changes) for (const s of d.sections) { const i = s.sentences.findIndex(x => keyOf(x) === key); if (i < 0) continue;
      if (to) { s.sentences[i] = { ...s.sentences[i], ...to }; moved.set(key, keyOf(to)); r[keyOf(to)] = r[key]; } else s.sentences.splice(i, 1); }
    d.sections = d.sections.filter(s => s.sentences.length); save(`${DOSSIERS}${id}.json`, d); save(`${REFS}${id}.json`, r); return moved;
  }
  /** Names in each section the sources that the sensitive check added for its sentences. */
  function resource(id, today) {
    const d = dossier(id), v = verdicts(id);
    for (const s of d.sections) for (const url of new Set(s.sentences.flatMap(x => (v[keyOf(x)]?.sensitive?.evidence ?? []).map(e => e.url)))) if (!s.sources.some(x => x.url === url)) s.sources.push({ url, title: `${facts[id].name}: ${publisher(url)}`, publisher: publisher(url), locator: 'Passage on the event named in this section', accessed_on: today });
    save(`${DOSSIERS}${id}.json`, d);
  }

  /** Deaths, injuries, legal matters, and whatever a checker marked: these need the second, sensitive check. */
  const sensitive = (id, words, every) => { const d = dossier(id), v = verdicts(id); return d ? d.sections.flatMap(sec => sec.sentences.filter(x => every || needsSecondCheck(x.en, v[keyOf(x)])).map(x => ({ key: keyOf(x), [ID]: id, name: facts[id].name, context: sec.sentences.map(y => y.uk).join(' '), en: x.en, uk: x.uk, verdict: v[keyOf(x)], url: v[keyOf(x)]?.evidence?.[0]?.url ?? '' }))) : []; };

  /** Six separate states for one constructor; none of them stands in for another. */
  function state(row, id, words, done) {
    const d = dossier(id), v = verdicts(id), xs = d?.sections.flatMap(s => s.sentences) ?? [], count = k => xs.reduce((n, x) => n + x[k].split(/\s+/).length, 0), mine = sensitive(id, words), en = count('en'), checked = xs.filter(x => v[keyOf(x)]?.verdict === 'supported');
    const moved = checked.filter(x => v[keyOf(x)].evidence.some(e => { const t = snapshot(e.url); return !t || sha256(normalizeWhitespace(t).slice(e.offset, e.offset + e.length)) !== e.sha256; })).length;
    const hosts = new Set(d?.sections.flatMap(s => s.sources.map(x => new URL(x.url).hostname.replace(/^www\./, '')))), unique = t => String([...new Set(digits(t).split(','))]), numbers = xs.filter(x => unique(x.en) !== unique(x.uk) && !spelled(x)).length;
    return { [ID]: id, tier: row.tier, starts: row.starts, wins: row.wins, titles: row.titles, sections: d?.sections.length ?? 0, sentences: xs.length, words_en: en, words_uk: count('uk'), guide: row.guide, editorial_coverage: en >= row.guide ? 'guide_reached' : 'below_guide', source_hosts: hosts.size,
      structural_check: !d ? 'not_rewritten' : numbers ? 'numbers_differ' : 'passed', claim_check: checked.length === xs.length && xs.length ? 'all_supported' : 'incomplete', stored_evidence: moved ? `${moved}_moved` : 'matches', sensitive_check: `${mine.filter(m => m.verdict?.sensitive?.status === 'AI_VERIFIED' || done[m.key]?.decision === 'approved').length}/${mine.length}`, open_questions: d?.open_questions.length ?? 0 };
  }

  const all = () => existsSync(at(DOSSIERS)) ? readdirSync(at(DOSSIERS)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)) : [];
  const pagesOf = id => new Set([...(extra[id] ?? []), ...(context?.(id).near ?? [])]);
  return { pagesOf, pack, build, morepack, extend, checkpack, accept, dossier, verdicts, keyOf, evidence, facts, all, sensitive, state, rewrite, resource };
}
