import { createHash } from 'node:crypto';
import publication from './circuit-release.json' with { type: 'json' };
import { circuitDossiers } from './circuit-dossiers/index.ts';
import { candidateCircuitNarratives, candidateCornerGuides, candidateCornerSources } from './circuit-candidates.ts';

type HumanEdition = { circuit_id: string; content_sha256: string; author: string; reviewer: string;
  actor: 'human'; decision: 'approved'; approved_at: string };
/**
 * Owner policy 2026-12-01: human approval is not required. An automated edition is truthful about what
 * verified it (pinned F1DB dataset checks, fetched-source checks, EN/UK parity) and is bound to the exact
 * content digest. It never names a human reviewer.
 */
type AutomatedEdition = { circuit_id: string; content_sha256: string; actor: 'automated'; decision: 'automated_verified';
  verified_at: string; f1db_release: string; checks: { dataset_conflicts: number; unsupported_claims: number; unresolved_claims: number; en_uk_parity: boolean } };
type Edition = HumanEdition | AutomatedEdition;

export function circuitEditionDigest(circuitId: string) {
  return createHash('sha256').update(JSON.stringify({
    narrative: candidateCircuitNarratives.find(entry => entry.circuit_id === circuitId) ?? null,
    corners: candidateCornerGuides.find(guide => guide.circuit_id === circuitId) ?? null,
    sources: candidateCornerSources,
    dossier: circuitDossiers[circuitId] ?? null,
  })).digest('hex');
}

/** AI/source checks are evidence, not independent approval of individual turn mappings. */
export function hasPublicationReadyCornerGuide(circuitId: string) {
  // Ambiguous circuit IDs must never resolve to whichever guide happens to be first.
  const matches = candidateCornerGuides.filter(entry => entry.circuit_id === circuitId);
  if (matches.length !== 1) return false;
  const [guide] = matches;
  // JSON imports expose literal keys; review provenance is indexed by runtime source IDs.
  const sourceRegistry: Record<string, string> = candidateCornerSources;
  if (guide.review_status !== 'independent_review_approved') return false;
  // Two generic source URLs are not proof that every numbered apex belongs
  // to the stated historic layout. Approval requires a separately reviewed,
  // dated numbered map and an explicit human-checked turn-to-apex crosswalk.
  // None of the current research candidates has this receipt.
  const numberingEvidence = (guide as unknown as { numbering_evidence?: {
    source_key?: string;
    layout_id?: string;
    year?: number;
    evidence_kind?: string;
    apex_crosswalk_verified?: boolean;
    independently_reviewed_by?: string;
  } }).numbering_evidence;
  const mapKey = numberingEvidence?.source_key ?? '';
  if (!numberingEvidence ||
    numberingEvidence.evidence_kind !== 'dated_numbered_circuit_map' ||
    numberingEvidence.layout_id !== guide.layout_id ||
    numberingEvidence.year !== guide.numbering_year ||
    numberingEvidence.apex_crosswalk_verified !== true ||
    !numberingEvidence.independently_reviewed_by?.trim() ||
    !Object.hasOwn(sourceRegistry, mapKey) ||
    !sourceRegistry[mapKey]?.startsWith('https://') ||
    guide.sections.some(section => !section.sources.includes(mapKey))
  ) return false;
  if (!Number.isInteger(guide.numbered_turns) || guide.numbered_turns < 1) return false;
  if (!guide.layout_id?.trim() || !Number.isInteger(guide.numbering_year) || guide.numbering_year < 1950 || guide.numbering_year > 2100) return false;
  const ids = guide.sections.map(section => section.id);
  if (ids.some(id => !id?.trim()) || new Set(ids).size !== ids.length) return false;
  const numbers = guide.sections.flatMap(section => section.numbers);
  if (numbers.length !== guide.numbered_turns || new Set(numbers).size !== guide.numbered_turns) return false;
  if (numbers.some(number => !Number.isInteger(number) || number < 1 || number > guide.numbered_turns)) return false;
  if (guide.sections.some(section =>
    section.confirmation_status !== 'independently_verified' ||
    !section.explanation?.en?.trim() || !section.explanation?.uk?.trim() ||
    new Set(section.sources).size < 2 || section.sources.some(key =>
      !Object.hasOwn(sourceRegistry, key) ||
      !sourceRegistry[key]?.startsWith('https://')
    )
  )) return false;
  return true;
}

/** No runtime flag can publish research: an edition must match the exact content digest and pass the recorded checks. */
export function isCircuitEditionApproved(circuitId: string) {
  const editions = (publication.editions as Edition[]).filter(edition => edition.circuit_id === circuitId);
  if (editions.length !== 1) return false;
  const [edition] = editions;
  if (!/^[a-f0-9]{64}$/.test(edition.content_sha256) || edition.content_sha256 !== circuitEditionDigest(circuitId)) return false;
  if (edition.actor === 'automated') {
    const { checks } = edition;
    return edition.decision === 'automated_verified' && /^\d{4}-\d{2}-\d{2}$/.test(edition.verified_at) &&
      Boolean(edition.f1db_release?.trim()) && checks?.dataset_conflicts === 0 && checks.unsupported_claims === 0 &&
      checks.unresolved_claims === 0 && checks.en_uk_parity === true;
  }
  // Legacy human approvals remain valid but are no longer required.
  return edition.actor === 'human' && edition.decision === 'approved' &&
    Boolean(edition.reviewer?.trim() && edition.author?.trim()) && edition.reviewer !== edition.author &&
    /^\d{4}-\d{2}-\d{2}$/.test(edition.approved_at);
}
