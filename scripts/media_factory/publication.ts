/** From a candidate to the exact record a human approves, and from the human's decisions to the public registry. */
import { mediaFingerprint, publicationProblems, type MediaAsset } from '../../apps/web/src/components/media/registry.ts';

export type WebCopy = { sha256: string; width: number; height: number; bytes: number };
export type Decisions = { reviewer: string; reviewed_on: string;
  decisions: Record<string, { verdict: 'approve' | 'reject'; note: string; fingerprint: string;
    /** the person opened the proof of the rights of this very picture */
    evidence_reviewed?: boolean;
    /** the group decision this one belongs to; null for a decision about one picture */
    batch?: string | null;
    /** the separate checks the person has closed */
    resolved?: string[] }> };

/** Questions that a group decision can never close: disputed rights, an unconfirmed person, tobacco branding. */
export const SEPARATE_CHECKS = ['rights', 'identity', 'tobacco'] as const;

/** What would be published: the web copy instead of the original. Its fingerprint is what the reviewer signs. */
export function publicationPayload(candidate: MediaAsset, web: WebCopy): MediaAsset {
  return { ...candidate, status: 'candidate', review: null, content_sha256: web.sha256,
    image: { mime: 'image/webp', width: web.width, height: web.height },
    delivery: { local_path: `/media/${candidate.subject.type}/${candidate.id}.webp`, remote_url: null },
    rights_note: candidate.rights_note?.replace(' Collected automatically; a human has not confirmed the rights yet.', '') ?? null };
}

/** What the source does not state and the site must show: such a picture cannot be approved until the record is completed. */
export function missingFacts(candidate: MediaAsset, web: WebCopy): string[] {
  return publicationProblems(publicationPayload(candidate, web), '9999-12-31').filter(p => !p.startsWith('review'));
}

/** Only approvals of a named person, with a reason, after the proof was read, and for exactly the record shown, pass. */
export function approvedAssets(candidates: readonly MediaAsset[], web: Record<string, WebCopy>, input: Decisions,
  checks: Record<string, readonly string[]>): MediaAsset[] {
  if (!input.reviewer?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(input.reviewed_on)) throw new Error('A named reviewer and a date are required');
  const known = new Map(candidates.map(c => [c.id, c]));
  return Object.entries(input.decisions).flatMap(([id, decision]) => {
    const candidate = known.get(id);
    if (!candidate || !web[id]) throw new Error(`${id}: unknown candidate`);
    if (decision.verdict !== 'approve') return [];
    if (!decision.note?.trim()) throw new Error(`${id}: an approval needs a reason`);
    if (decision.evidence_reviewed !== true) throw new Error(`${id}: the proof of the rights was not opened`);
    if (!checks[id]) throw new Error(`${id}: the list of separate checks is missing`);
    if (checks[id].length && decision.batch) throw new Error(`${id}: needs a separate check and cannot be approved in a group`);
    const open = checks[id].filter(c => !decision.resolved?.includes(c));
    if (open.length) throw new Error(`${id}: open checks: ${open.join(', ')}`);
    const missing = missingFacts(candidate, web[id]);
    if (missing.length) throw new Error(`${id}: the record is not complete: ${missing.join('; ')}`);
    const payload = publicationPayload(candidate, web[id]), fingerprint = mediaFingerprint(payload);
    if (decision.fingerprint !== fingerprint) throw new Error(`${id}: the record changed after it was reviewed`);
    return [{ ...payload, status: 'verified' as const,
      review: { actor: 'human' as const, reviewer: input.reviewer.trim(), reviewed_on: input.reviewed_on, note: decision.note.trim(), payload_sha256: fingerprint } }];
  });
}
