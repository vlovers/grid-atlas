import { createHash } from 'node:crypto';
import type { Mention } from './season-encyclopedia';

type Bilingual = { en: string; uk: string };
export type Biography = {
  driver: string; dataset_release: string; research_limitations: string;
  sections: { id: string; title: Bilingual; body: Bilingual; links: { en: Mention[]; uk: Mention[] };
    sources: { url: string; title: string; publisher: string; locator: string; accessed_on: string }[] }[];
};
export type BiographyFile = {
  biography: Biography; edition: { driver: string; content_sha256: string; actor: string; decision: string; verified_on: string; f1db_release: string };
  approval?: { content_sha256: string; decision: string; reviewer: string; on: string };
};
const https = (value: string) => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } };
const filled = (text: Bilingual) => Boolean(text.en.trim() && text.uk.trim());

/**
 * The site shows a biography only with the editor's own decision about this exact text. A private preview may ask for
 * checked but undecided ones; they come back marked, so that the page can say what they are.
 */
export function readBiography(file: BiographyFile | null, driver: string, preview = false): { biography: Biography; approved: boolean } | null {
  try {
    if (!file) return null;
    const { biography, edition, approval } = file, digest = createHash('sha256').update(JSON.stringify(biography)).digest('hex');
    if (biography.driver !== driver || edition.driver !== driver || edition.actor !== 'automated' || edition.decision !== 'automated_verified' || edition.content_sha256 !== digest || edition.f1db_release !== biography.dataset_release) return null;
    const approved = approval?.decision === 'approved' && approval.content_sha256 === digest && Boolean(approval.reviewer.trim());
    if (!approved && !preview) return null;
    const sound = biography.sections.length > 0 && new Set(biography.sections.map(s => s.id)).size === biography.sections.length &&
      biography.sections.every(s => filled(s.title) && filled(s.body) && s.sources.length > 0 && s.sources.every(x => https(x.url) && x.title.trim() && x.publisher.trim()));
    return sound ? { biography, approved } : null;
  } catch { return null; }
}
