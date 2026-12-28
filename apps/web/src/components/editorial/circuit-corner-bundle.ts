import { createHash } from 'node:crypto';

type Bilingual = { en: string; uk: string };
type DriverMention = { text: string; driver: string };
export type Corner = {
  key: string; name: Bilingual | null; /** where an unnamed corner lies, never a name */ place: Bilingual | null; aliases: { name: string; period: string | null }[];
  numbers: number[]; points: [number, number][]; labels: [number, number][];
  /** The description comes first, without a race; every other part tells one event of one race. */
  parts: (Bilingual & { race?: { key: string; page: string; year: number }; links: { en: DriverMention[]; uk: DriverMention[] } })[];
  sources: string[];
};
export type CornerLayout = { id: string; km: number; first: number; last: number; numbering: { year: number; source: string } | null; corners: Corner[] };
export type CornerBundle = { circuit_id: string; dataset_release: string; layouts: CornerLayout[]; research_limitations: string;
  edition: { content_sha256: string; actor: string; decision: string; verified_on: string } };

const https = (value: string) => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } };
const inside = (p: number[]) => p.length === 2 && p.every(n => Number.isFinite(n) && n >= -40 && n <= 540);

/** One automated edition whose digest matches the exact text; numbers only where a dated map is named. */
export function readCornerBundle(value: unknown, circuitId: string): CornerBundle | null {
  try {
    const bundle = value as CornerBundle, { edition, ...text } = bundle;
    if (bundle.circuit_id !== circuitId || edition.actor !== 'automated' || edition.decision !== 'automated_verified' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(edition.verified_on) || !bundle.layouts.length ||
        edition.content_sha256 !== createHash('sha256').update(JSON.stringify(text)).digest('hex')) return null;
    const sound = bundle.layouts.every(layout => {
      const numbers = layout.corners.flatMap(c => c.numbers);
      if (layout.numbering ? !https(layout.numbering.source) || numbers.some((n, i) => n !== i + 1) : numbers.length) return false;
      return new Set(layout.corners.map(c => c.key)).size === layout.corners.length && layout.corners.every(c =>
        c.points.length === c.labels.length && [...c.points, ...c.labels].every(inside) &&
        c.parts.every(x => Boolean(x.en.trim() && x.uk.trim())) && (!c.parts.length || c.sources.length > 0) && c.sources.every(https));
    });
    return sound ? bundle : null;
  } catch { return null; }
}
