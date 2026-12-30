/**
 * Second check of sensitive statements (owner policy 2026-12-25): an authoritative primary source or two independent
 * reliable ones, read by a checker who did not write the text. The result is AI_VERIFIED, never a human approval.
 *
 *   sensitive pack <circuits|constructors|seasons|races|drivers> [--keys=file]   numbered statements with passages from every stored source
 *     the file is a list of keys, or {key: [[url, phrase], ...]} to name passages by hand
 *   sensitive sample <circuits|constructors|seasons|races|drivers> <n> <seed> random shown sentences for the audit, repeatable by the seed
 *   sensitive accept <file> <checker>                      answers → verdicts, corrections and section sources
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { normalizeWhitespace } from '../packages/editorial-evidence/src/index.ts';
import { sha256 } from '../packages/editorial-policy/src/index.ts';

export const AI_VERIFIED = 'AI_VERIFIED', PACK = '.grid-atlas/sensitive-pack.json';
/** Words that make a sentence sensitive even when no checker marked it. */
export const SENSITIVE = /\b(kill(ed|ing|s)?|died|dies|deaths?|deadly|fatal\w*|injur\w+|lost (his|her|their) li(fe|ves)|casualt\w+|coma|paraly\w+|lawsuit|sued|court|judge|convict\w+|arrest\w*|bribe\w*|corrupt\w*|fraud|prosecut\w+|bankrupt\w*|illegal\w*|kidnap\w*|massacre|disaster|dead(?! heat)|burns|severed|manslaughter|homicide|murder\w*|suicide|theft|stole\w*|spying|spied|espionage|liquidat\w+|receivership|administration order|collaborat\w+ with the (Nazi|German)\w*|doping|cheat\w*|assaulted)\b/i;
export const needsSecondCheck = (en, verdict) => Boolean(verdict?.sensitive) || /human_review/.test(verdict?.note ?? '') || SENSITIVE.test(en);
const SPLIT = /(?<=[.!?»”"])\s+(?=[A-ZÀ-ÝА-ЯҐЄІЇ«“"0-9])/;
/** Sites of one publisher are one source, however many pages they have. */
const FAMILY = { 'motorsport.com': 'motorsport-network', 'autosport.com': 'motorsport-network', 'the-race.com': 'the-race', 'formula1.com': 'formula1', 'fia.com': 'fia' };
export const publisher = url => { const h = new URL(url).hostname.replace(/^www\./, ''), base = h.split('.').slice(/\.(co|com|org|net|gov)\.[a-z]{2}$/.test(h) ? -3 : -2).join('.'); return FAMILY[base] ?? base; };
const EVENT = { killed: /kill|died|dead|death|fatal|lost (his|her) life|tué|mort|décè|meurt|tödlich|starb|ucciso|morì|morto/i, hurt: /injur|hurt|broke|broken|fractur|burn|bless|cassé|coma|paraly|ferito|verletz/i, law: /court|sued|lawsuit|judge|convict|arrest|bankrupt|liquidat|receiver|administrat|illegal|fraud|tribunal|faillite/i };

export function sensitiveTools({ at, json, save, urls, snapshot, items, tools, applyCircuitFix, verdictFile }) {
  const tokens = t => [...new Set(normalizeWhitespace(t).replace(/['’]s\b/g, '').match(/[A-ZÀ-Ý][\p{L}-]{2,}|\d{2,}/gu) ?? [])].map(w => w.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
  let pool;
  const load = () => { if (pool) return pool; const seen = new Set(), df = new Map(); pool = { rows: [], df };
    for (const url of urls()) { if (!url.startsWith('https:') || /wikipedia\.org|wikiwand|fandom|race-result/.test(url)) continue; const raw = snapshot(url); if (!raw) continue; const text = normalizeWhitespace(raw), h = sha256(text); if (seen.has(h)) continue; seen.add(h);
      const parts = text.split(SPLIT); let offset = 0;
      for (const s of parts) { const from = text.indexOf(s, offset); offset = from + s.length; if (s.length < 25 || s.length > 1200) continue; const set = new Set(tokens(s)); pool.rows.push({ url, from, s, set, text }); set.forEach(t => df.set(t, (df.get(t) ?? 0) + 1)); } }
    return pool; };

  /** `hints` name passages by address and a phrase, for pages that the search does not rank high enough. */
  function passages(item, hints = []) {
    const { rows, df } = load(), names = tokens(item.en), near = tokens(item.before ?? ''), idf = t => Math.log(rows.length / (df.get(t) ?? rows.length)), kinds = Object.values(EVENT).filter(r => r.test(item.en)), out = [], per = new Map();
    const scored = rows.map((r, i) => { let s = 0; const around = [rows[i - 1], rows[i + 1]].filter(x => x?.url === r.url);
      for (const t of names) if (r.set.has(t)) s += idf(t); else if (around.some(x => x.set.has(t))) s += idf(t) / 2;
      for (const t of near) if (!names.includes(t) && (r.set.has(t) || around.some(x => x.set.has(t)))) s += idf(t) / 3;
      if (item.pages?.has(r.url)) s *= 1.7; // a race's own pages before everything else that shares its names
      const event = !kinds.length || kinds.some(k => k.test(r.s) || around.some(x => k.test(x.s))); if (event) s += 4;
      return { r, s, ok: event && [...names, ...near].some(t => !/^\d+$/.test(t) && idf(t) > 4.5 && (r.set.has(t) || around.some(x => x.set.has(t)))) }; }).filter(x => x.ok && x.s > 10).sort((a, b) => b.s - a.s);
    const push = (url, from, end, text) => { if (out.some(p => p.url === url && from < p.offset + p.length && end > p.offset)) return; out.push({ url, offset: from, length: end - from, quote: text.slice(from, end) }); per.set(publisher(url), (per.get(publisher(url)) ?? 0) + 1); };
    for (const e of item.evidence) { const text = normalizeWhitespace(snapshot(e.url) ?? ''); if (text) push(e.url, e.offset, e.offset + e.length, text); }
    for (const [url, phrase] of hints) { const text = normalizeWhitespace(snapshot(url) ?? ''), at0 = text.indexOf(phrase); if (at0 < 0) throw new Error(`${item.key}: "${phrase}" is not on ${url}`); push(url, Math.max(0, at0 - 160), Math.min(text.length, at0 + phrase.length + 300), text); }
    const best = scored[0]?.s ?? 0;
    for (const { r, s } of scored) { if (out.length >= (item.pages ? 7 : 6) || s < best * (item.pages ? 0.35 : 0.5)) break; if ((per.get(publisher(r.url)) ?? 0) >= 2) continue; push(r.url, Math.max(0, r.from - 110), Math.min(r.text.length, r.from + Math.min(r.s.length, 340) + 120), r.text); }
    return out;
  }

  function pack(cat, keys, hints) {
    return print(cat, items(cat, Boolean(keys)).filter(i => keys ? keys.has(i.key) : i.verdict?.sensitive?.status !== AI_VERIFIED), hints);
  }
  const sample = (cat, n, seed) => print(cat, items(cat, true).map(i => [sha256(`${seed}:${i.key}`), i]).sort(([a], [b]) => a < b ? -1 : 1).slice(0, n).map(([, i]) => i));

  function print(cat, todo, hints = {}) {
    const saved = existsSync(at(PACK)) ? json(PACK) : {}, out = [];
    for (const i of todo) { const found = passages(i, hints[i.key]); saved[i.key] = { cat, owner: i.owner, en: i.en, uk: i.uk, passages: found.map(({ url, offset, length }) => ({ url, offset, length })) };
      out.push(`\n[${i.key}] ${i.name}${i.before ? `\nBEFORE ${i.before}` : ''}\nEN ${i.en}\nUK ${i.uk}${i.f1db ? '\nF1DB: the pinned archive also supports the result data here' : ''}`, ...found.map((p, n) => `(${n + 1}) ${publisher(p.url)}${/19\d\d|20[0-2]\d/.test(p.url) ? ` ${p.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 90)}` : ''}: ${p.quote}`)); }
    save(PACK, saved); return out.join('\n');
  }

  function accept(file, checker, on) {
    if (!checker) throw new Error('checker is required');
    const packed = json(PACK), current = new Map(['circuits', 'constructors', 'seasons', 'races', 'corners', 'drivers'].flatMap(c => items(c, true)).map(i => [i.key, i])), jobs = [], waiting = [];
    for (const raw of readFileSync(file, 'utf8').split('\n')) { const l = raw.trim(); if (!l) continue;
      const [, key, op, rest] = l.match(/^([0-9a-f]{16}) (ok|fix|cut|need|owner)\b\s*(.*)$/) ?? []; if (!key) throw new Error(`cannot read: ${l.slice(0, 90)}`);
      const p = packed[key], item = current.get(key); if (!p || !item) throw new Error(`${key}: not in the pack or changed since`);
      if (op === 'need' || op === 'owner') { waiting.push({ key, op, owner: item.owner, why: rest }); continue; }
      if (op === 'cut') { jobs.push({ key, item, p, text: null }); continue; }
      const [, basis, refs, tail = ''] = rest.match(/^(primary|two|plain|named)\s+([\d ,f]+?)\s*(?:\|\s*(.*))?$/) ?? []; if (!basis) throw new Error(`${key}: basis`);
      const evidence = refs.split(/[ ,]+/).filter(r => r && r !== 'f').map(n => { const e = p.passages[n - 1]; if (!e) throw new Error(`${key}: no passage ${n}`); return { ...e, sha256: sha256(normalizeWhitespace(snapshot(e.url)).slice(e.offset, e.offset + e.length)) }; });
      if (basis === 'two' && new Set(evidence.map(e => publisher(e.url))).size < 2) throw new Error(`${key}: two publishers are needed`);
      const parts = tail.split('|').map(x => x.trim()), why = parts[0];
      if (basis !== 'two' && !why) throw new Error(`${key}: say why this source is primary, or why the statement is plain`);
      let text; if (op === 'fix') { const m = (basis === 'two' && parts.length === 1 ? tail : parts.slice(1).join('|')).split('=>').map(x => x.trim()); if (m.length !== 2 || !m[0] || !m[1]) throw new Error(`${key}: write EN => UK`); text = { en: m[0], uk: m[1] }; }
      jobs.push({ key, item, p, text, record: { status: AI_VERIFIED, basis: { primary: 'authoritative_primary', two: 'two_independent', plain: 'not_sensitive', named: 'single_publisher_named' }[basis], ...(why && !(text && basis === 'two') ? { why } : {}), evidence, checker, checked_on: on } }); }
    const tally = {};
    for (const [owner, mine] of Object.entries(Object.groupBy(jobs, j => `${j.p.cat}/${j.item.owner}`))) {
      const [cat, id] = owner.split('/'), path = verdictFile(cat, id), v = json(path);
      const moved = cat !== 'circuits' ? tools(cat).rewrite(id, mine.filter(j => j.text !== undefined).map(j => ({ key: j.key, to: j.text }))) : applyCircuitFix(id, mine.filter(j => j.text !== undefined).map(j => ({ item: j.item, to: j.text })));
      for (const j of mine) { const next = j.text ? moved.get(j.key) : j.key, old = v.verdicts[j.key] ?? {}; tally[j.text === null ? 'cut' : j.text ? 'fixed' : j.record.basis] = (tally[j.text === null ? 'cut' : j.text ? 'fixed' : j.record.basis] ?? 0) + 1;
        if (j.text !== undefined) delete v.verdicts[j.key]; if (j.text === null) continue;
        v.verdicts[next] = j.text ? { en: j.text.en, verdict: 'supported', evidence: cat !== 'circuits' ? j.record.evidence : j.record.evidence[0], note: 'corrected in the sensitive check', checker, checked_on: on, sensitive: j.record } : old.verdict ? { ...old, sensitive: j.record } : { en: j.item.en, verdict: 'supported', evidence: cat !== 'circuits' ? j.record.evidence : j.record.evidence[0], checker, checked_on: on, sensitive: j.record }; }
      save(path, v); if (cat !== 'circuits') tools(cat).resource(id, on);
    }
    if (waiting.length) writeFileSync(at(`.grid-atlas/sensitive-open-${checker}.json`), JSON.stringify(waiting, null, 1));
    console.log(JSON.stringify({ ...tally, need: waiting.filter(w => w.op === 'need').length, owner: waiting.filter(w => w.op === 'owner').length }));
  }
  return { pack, sample, accept };
}
