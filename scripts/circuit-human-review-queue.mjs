#!/usr/bin/env node
/**
 * Consolidated queue of what still needs a person, derived only from existing evidence files.
 * No verdicts are created here and nothing is approved: every list is "not yet verified".
 * Usage: node scripts/circuit-human-review-queue.mjs   → docs/editorial/circuit-evidence/human-review-queue.json
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const ev = join(root, 'docs/editorial/circuit-evidence');
const load = p => JSON.parse(readFileSync(p, 'utf8'));
const tasks = load(join(ev, 'factcheck-tasks.json'));
const status = Object.values(load(join(ev, 'source-status.json')));
const revisions = load(join(ev, 'pilot-revisions.json')).revisions;
const verified = new Set();
for (const f of readdirSync(join(ev, 'pilot-factcheck'))) for (const r of load(join(ev, 'pilot-factcheck', f)).records) if (r.final === 'verified') verified.add(r.claim_id);
const ids = pred => tasks.filter(pred).map(t => t.claim_id).sort();
const dossierDir = join(root, 'apps/web/src/components/editorial/circuit-dossiers');
const blocked = new Map(status.filter(s => s.outcome !== 'live').map(s => [s.url, s.outcome]));
const blockedByDossier = {};
for (const f of readdirSync(dossierDir)) for (const u of new Set(readFileSync(join(dossierDir, f), 'utf8').match(/https:\/\/[^"\s]+/g) ?? [])) if (blocked.has(u)) (blockedByDossier[f.replace('.json', '')] ??= []).push({ url: u, outcome: blocked.get(u) });
const queue = {
  schema_version: 1,
  kind: 'circuit_human_review_queue',
  f1db_release: 'v2026.17.0',
  publication_allowed: false,
  independent_approval: false,
  note: 'Derived from existing evidence files. Nothing here is a verdict or an approval.',
  counts: {
    claims: tasks.length,
    verified_by_policy_with_independent_checker: verified.size,
    dataset_supported_machine_checked: ids(t => t.status === 'dataset_supported').length,
    passages_cover_all_numbers_needs_independent_read: ids(t => t.status === 'passages_cover_numbers' && !verified.has(t.claim_id)).length,
    passages_partial_needs_research: ids(t => t.status === 'passages_partial').length,
    no_passage_in_cited_sources_rewrite_or_source: ids(t => t.status === 'no_passage_in_live_sources').length,
    cited_sources_unavailable: ids(t => t.status === 'cited_sources_unavailable' || t.status === 'no_cited_sources').length,
  },
  claim_ids: {
    verified_by_policy: [...verified].sort(),
    dataset_supported: ids(t => t.status === 'dataset_supported'),
    passages_cover_numbers: ids(t => t.status === 'passages_cover_numbers' && !verified.has(t.claim_id)),
    passages_partial: ids(t => t.status === 'passages_partial'),
    no_passage_in_live_sources: ids(t => t.status === 'no_passage_in_live_sources'),
    cited_sources_unavailable: ids(t => t.status === 'cited_sources_unavailable' || t.status === 'no_cited_sources'),
  },
  editor_confirmation: {
    note: 'Eleven conflicts between byte-pinned prose and sources were corrected in the research drafts (EN and UK). An editor must confirm the corrected wording.',
    corrections: revisions.filter(r => /:editor_conflict/.test(r.claim)).map(r => ({ claim: r.claim, lang: r.lang, reason: r.reason })),
  },
  bot_blocked_or_unreachable_dossier_sources: blockedByDossier,
  required_human_roles: ['independent fact-checker', 'editor', 'Ukrainian localizer'],
};
writeFileSync(join(ev, 'human-review-queue.json'), `${JSON.stringify(queue, null, 1)}\n`);
console.log(JSON.stringify(queue.counts, null, 1));
