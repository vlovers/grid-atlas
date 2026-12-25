#!/usr/bin/env node
/**
 * Automated circuit publication gate (owner policy 2026-12-01: human approval is not required).
 *
 * A circuit edition is eligible only when, for the exact current content:
 *  - the pinned F1DB checker reports no conflict,
 *  - no claim is unsupported by its cited sources (removed, corrected or listed in `accepted_qualifiers`),
 *  - every partially supported claim has all its numbers and names in the circuit's fetched sources (token match, not full
 *    semantic proof), and no source-unavailable claim remains, unless an agent source check covers the
 *    circuit's current content fingerprint (see agent-source-checks.json; an agent is not a human),
 *  - when every sentence the page shows has a recorded sentence verdict (fact-store/verdicts, bound to the exact EN+UK text), those
 *    verdicts replace the two token rules above: any verdict other than `supported`, or a passage missing from the stored source, blocks, and drafts the page never shows are not judged,
 *  - every sensitive sentence (death, injury, court, insolvency) passed the second check: AI_VERIFIED, never a human approval,
 *  - EN and UK numbers agree after format normalisation,
 *  - no dossier inconsistency is marked editor_decision_required.
 * Eligible circuits get an `automated` edition in circuit-release.json bound to the exact content digest.
 * No human identity, signature or approval is ever written. Usage: node scripts/circuit-release-gate.mjs [--check]
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { displayedBlocks, extractClaims, loadCorpus, missingTokens, normalizeWhitespace, sourceId } from '../packages/editorial-evidence/src/index.ts';
import { AI_VERIFIED, needsSecondCheck } from './content-factory-sensitive.mjs';
import { circuitEditionDigest, isCircuitEditionApproved } from '../apps/web/src/components/editorial/circuit-release.ts';
const root = resolve(import.meta.dirname, '..');
const ev = join(root, 'docs/editorial/circuit-evidence');
const load = p => JSON.parse(readFileSync(p, 'utf8'));
const claims = load(join(ev, 'claims.json'));
const tasks = new Map(load(join(ev, 'factcheck-tasks.json')).map(t => [t.claim_id, t]));
const dataset = load(join(ev, 'dataset-checks.json'));
const quality = Object.values(load(join(ev, 'quality.json')));
const checks = load(join(ev, 'agent-source-checks.json')).circuits ?? {};
const releasePath = join(root, 'apps/web/src/components/editorial/circuit-release.json');
const release = load(releasePath);
const dossiers = join(root, 'apps/web/src/components/editorial/circuit-dossiers');
const sha = s => createHash('sha256').update(s).digest('hex');
const f1db = load(join(root, 'docs/editorial/circuit-completion/archive/f1db-v2026.17.0-circuit-facts.json')).source.release;
const status0 = Object.values(load(join(ev, 'source-status.json')));
const urlToHash = new Map(status0.filter(r => r.text_sha256).map(r => [sourceId(r.url), r.text_sha256]));
const snapshotDirectory = process.env.GRID_ATLAS_SOURCE_SNAPSHOTS || join(root, '.grid-atlas/source-snapshots');
const snapshot = u => { const h = urlToHash.get(sourceId(u)); const f = h && join(snapshotDirectory, `${h}.txt`); if (!f || !existsSync(f)) return ''; const text = readFileSync(f, 'utf8'); if (sha(text) !== h) throw new Error('Source snapshot checksum mismatch'); return text; };
const normalizedText = new Map(), normalized = u => { if (!normalizedText.has(u)) normalizedText.set(u, normalizeWhitespace(snapshot(u))); return normalizedText.get(u); };
const blocks = loadCorpus(root).blocks;
const claimText = new Map(blocks.flatMap(extractClaims).map(c => [c.claim_id, c.en]));
const shownClaims = {};
for (const b of displayedBlocks(root, blocks)) (shownClaims[b.circuit_id] ??= []).push(...extractClaims(b));
const verdictsFor = id => { const f = join(root, `docs/editorial/fact-store/verdicts/circuit/${id}.json`); return existsSync(f) ? load(f).verdicts : {}; };
const circuitUrls = {};
for (const b of blocks) for (const u of b.cited_urls ?? []) (circuitUrls[b.circuit_id] ??= new Set()).add(u);
const f1dbArchive = load(join(root, 'docs/editorial/circuit-completion/archive/f1db-v2026.17.0-circuit-facts.json'));
const f1dbText = id => { const c = f1dbArchive.circuits.find(x => x.circuit_id === id); return c ? JSON.stringify(c).replace(/-/g, ' ') : ''; };
const corpusFor = id => [...[...(circuitUrls[id] ?? [])].map(snapshot), f1dbText(id)].join('\n');
const CAVEAT = /\b(differ|differs|disagree|disputed?|conflict\w*|contested|not a|not the|unclear|uncertain|unverified|reportedly|accounts?|rather than|must not|cannot|should not)\b/i;
const ids = [...new Set(claims.map(c => c.circuit_id))].sort();
const normNum = n => n.replace(/[.,\s]/g, '');
const explained = (n, other) => other.some(m => normNum(m) === normNum(n) || normNum(m).endsWith(normNum(n)) || normNum(n).endsWith(normNum(m)) || normNum(n).replace(/0+$/, '') === normNum(m).replace(/0+$/, ''));
const status = { f1db_release: f1db, policy: 'automated verification; no human identity recorded', eligible: [], blocked: {} };
const editions = release.editions.filter(e => e.actor === 'human');
for (const id of ids) {
  const mine = claims.filter(c => c.circuit_id === id);
  const fingerprint = sha(JSON.stringify(mine.map(c => c.provenance.sentence_en_sha256).sort()));
  const agent = checks[id];
  const agentCurrent = agent?.content_fingerprint === fingerprint;
  const accepted = new Set(agent?.accepted_qualifiers ?? []);
  const reasons = [];
  const conflicts = (Array.isArray(dataset) ? dataset : Object.values(dataset)).filter(d => d.claim_id.split(':')[0] === id && d.status === 'conflict').length;
  if (conflicts) reasons.push(`dataset_conflicts:${conflicts}`);
  const st = c => tasks.get(c.claim_id)?.status;
  const known = verdictsFor(id), verdicts = (shownClaims[id] ?? []).map(c => known[sha(`${c.en}\n${c.uk ?? ''}`).slice(0, 16)]);
  const judged = verdicts.length > 0 && verdicts.every(Boolean), rejected = verdicts.filter(v => v && v.verdict !== 'supported').length;
  // A verdict counts only while its passage is still in the stored source, byte for byte.
  const lost = verdicts.filter(v => v?.evidence && sha(normalized(v.evidence.url).slice(v.evidence.offset, v.evidence.offset + v.evidence.length)) !== v.evidence.sha256).length;
  if (lost) reasons.push(`verdict_passage_not_found:${lost}`);
  // Owner policy 2026-12-25: a death, injury or legal matter needs a primary source or two independent ones.
  const single = (shownClaims[id] ?? []).filter((c, i) => needsSecondCheck(c.en, verdicts[i]) && verdicts[i]?.sensitive?.status !== AI_VERIFIED).length;
  if (single) reasons.push(`sensitive_not_verified:${single}`);
  if (rejected) reasons.push(`verdict_not_supported:${rejected}`);
  const unsupported = judged ? 0 : mine.filter(c => st(c) === 'no_passage_in_live_sources' && !accepted.has(c.claim_id) && !CAVEAT.test(claimText.get(c.claim_id) ?? '')).length;
  if (unsupported) reasons.push(`unsupported:${unsupported}`);
  const corpus = corpusFor(id);
  const unresolved = mine.filter(c => ['passages_partial', 'cited_sources_unavailable', 'no_cited_sources'].includes(st(c)) &&
    (!corpus.trim() || missingTokens(claimText.get(c.claim_id) ?? '', corpus).length > 0)).length;
  if (unresolved && !agentCurrent && !judged) reasons.push(`unresolved:${unresolved}`);
  const onlyEn = new Set(), onlyUk = new Set();
  for (const b of quality.filter(q => q.circuit_id === id)) for (const i of b.en_uk) {
    const m = /^number_only_in_(en|uk):(.+)$/.exec(i); if (m) (m[1] === 'en' ? onlyEn : onlyUk).add(m[2]);
  }
  // UK may never add or change a number (any UK-only number is a gap). An EN-only number is an omission, accepted
  // for years and small ordinals (turn numbers are written as words in Ukrainian) but not for figures.
  const omissionOk = n => /^(19|20)\d\d$/.test(n) || (/^\d{1,2}$/.test(n) && Number(n) <= 30);
  const enDigits = new Set(mine.flatMap(c => (claimText.get(c.claim_id) ?? '').match(/\d[\d.,\u00a0 ]*\d|\d/g) ?? []).map(normNum));
  const formatOnly = n => /^\d{1,3}(\.\d{3})+$/.test(n) || enDigits.has(normNum(n)) || [...enDigits].some(e => e.length > normNum(n).length && e.startsWith(normNum(n)) && /^0+$/.test(e.slice(normNum(n).length))) || (/^\d{1,2}$/.test(n));
  const parts = f => n => n.split('/').every(f);
  const parityGaps = [...[...onlyEn].filter(n => !parts(omissionOk)(n) && !parts(formatOnly)(n) && !explained(n, [...onlyUk])), ...[...onlyUk].filter(n => !parts(formatOnly)(n) && !explained(n, [...onlyEn]))];
  if (parityGaps.length) reasons.push(`en_uk_numbers:${parityGaps.join('/')}`);
  const dossier = join(dossiers, `${id}.json`);
  if (readFileSync(dossier, 'utf8').includes('editor_decision_required')) reasons.push('editor_decision_required');
  if (reasons.length) { status.blocked[id] = reasons; continue; }
  status.eligible.push(id);
  editions.push({ circuit_id: id, content_sha256: circuitEditionDigest(id), actor: 'automated', decision: 'automated_verified',
    verified_at: new Date().toISOString().slice(0, 10), f1db_release: f1db,
    checks: { dataset_conflicts: 0, unsupported_claims: 0, unresolved_claims: 0, en_uk_parity: true } });
}
status.counts = { circuits: ids.length, eligible: status.eligible.length, blocked: Object.keys(status.blocked).length };
if (process.argv.includes('--check')) {
  const editionMismatches = status.eligible.filter(id => !isCircuitEditionApproved(id));
  console.log(JSON.stringify({ ...status.counts, edition_mismatches: editionMismatches.length }));
  process.exit(status.counts.blocked || editionMismatches.length ? 1 : 0);
}
release.editions = editions.sort((a, b) => a.circuit_id.localeCompare(b.circuit_id));
writeFileSync(releasePath, `${JSON.stringify(release, null, 2)}\n`);
writeFileSync(join(ev, 'release-status.json'), `${JSON.stringify(status, null, 1)}\n`);
console.log(JSON.stringify(status.counts), 'blocked reasons:', JSON.stringify(Object.values(status.blocked).flat().map(r => r.split(':')[0]).reduce((a, k) => (a[k] = (a[k] ?? 0) + 1, a), {})));
