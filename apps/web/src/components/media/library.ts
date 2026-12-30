import publication from './publication.json' with { type: 'json' };
import { publicationProblems, subjectMediaKinds, type MediaAsset, type MediaSubject } from './registry.ts';

export const LIBRARY_PAGE = 24;
export type LibraryFilter = { type?: MediaSubject['type']; decade?: number; page?: number };
const today = () => new Date().toISOString().slice(0, 10);

let kept: { day: string; list: MediaAsset[] } | undefined;
/** Every picture a visitor may see: verified by a person, complete in rights and text, and of a kind that fits its subject. */
export function publishedMedia(assets: readonly MediaAsset[] = publication.assets as MediaAsset[], asOf = today()): MediaAsset[] {
  if (assets === publication.assets && kept?.day === asOf) return kept.list;
  const seen = new Map<string, number>();
  for (const asset of assets) seen.set(asset.id, (seen.get(asset.id) ?? 0) + 1);
  const list = assets.filter(asset => asset.status === 'verified' && seen.get(asset.id) === 1 && subjectMediaKinds(asset.subject).includes(asset.kind) && !publicationProblems(asset, asOf).length);
  // the registry is part of the build: its answer changes only with the day
  if (assets === publication.assets) kept = { day: asOf, list };
  return list;
}

export function readLibraryFilter(query: Record<string, string | string[] | undefined>): LibraryFilter {
  const one = (key: string) => typeof query[key] === 'string' ? query[key] as string : '', type = one('type'), decade = one('decade'), page = one('page');
  return {
    ...(['driver', 'constructor', 'circuit', 'race'].includes(type) ? { type: type as MediaSubject['type'] } : {}),
    ...(/^(18|19|20)\d0$/.test(decade) ? { decade: Number(decade) } : {}),
    ...(/^[1-9]\d{0,3}$/.test(page) ? { page: Number(page) } : {}),
  };
}

export const decadeOf = (asset: MediaAsset) => asset.historical_context.year === null ? null : Math.floor(asset.historical_context.year / 10) * 10;

/** One page of the library in the order of the years; undated pictures stand last. */
export function libraryPage(assets: readonly MediaAsset[], filter: LibraryFilter) {
  const found = assets.filter(a => (!filter.type || a.subject.type === filter.type) && (filter.decade === undefined || decadeOf(a) === filter.decade))
    .sort((a, b) => (a.historical_context.year ?? 9999) - (b.historical_context.year ?? 9999) || a.id.localeCompare(b.id));
  const pages = Math.max(1, Math.ceil(found.length / LIBRARY_PAGE)), page = Math.min(filter.page ?? 1, pages);
  return { total: found.length, pages, page, items: found.slice((page - 1) * LIBRARY_PAGE, page * LIBRARY_PAGE),
    types: [...new Set(assets.map(a => a.subject.type))], decades: [...new Set(assets.map(decadeOf).filter(d => d !== null))].sort((a, b) => a - b) };
}

/** Pictures for a text that has no subject of its own: those of the races it tells about, then of its people. */
export function mediaFor(subjects: readonly MediaSubject[], assets: readonly MediaAsset[] = publication.assets as MediaAsset[], asOf = today()): MediaAsset[] {
  const open = publishedMedia(assets, asOf);
  return [...new Set(subjects.flatMap(s => open.filter(a => a.subject.type === s.type && a.subject.id === s.id)))];
}
