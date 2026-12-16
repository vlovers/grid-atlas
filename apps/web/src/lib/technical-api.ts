import { cache } from 'react';
import { notFound } from 'next/navigation';
import { ApiRequestError, requestApi } from './api-client';

export const technicalKinds = ['cars', 'engines', 'engine-manufacturers', 'tyre-manufacturers'] as const;
export type TechnicalKind = typeof technicalKinds[number];
export type TechnicalProvenance = { source_slug: string; release_tag: string; sha256: string; source_locator: string; content_hash: string; attribution: string };
export type TechnicalSummary = { id: string; kind: TechnicalKind; name: string; source_fields: Record<string, unknown>; observed_years: number[]; first_year: number | null; last_year: number | null; constructor: { id: string; name: string } | null; manufacturer: { id: string; name: string } | null; provenance: TechnicalProvenance; has_seasonal_evidence: boolean };
export type TechnicalPage<T> = { data: T[]; total: number; limit: number; offset: number };
export type TechnicalSeason = { year: number; entrant: { id: string; name: string }; constructor: { id: string; name: string }; engine_manufacturer: { id: string; name: string }; source_locator: string; content_hash: string };
export type TechnicalDetail = TechnicalSummary & { seasonal_associations: TechnicalPage<TechnicalSeason>; related: TechnicalPage<TechnicalSummary> & { semantics: string }; drivers: TechnicalPage<{ id: string; name: string; years: number[] }> & { semantics: string }; research_assertions: unknown[]; race_results: TechnicalPage<unknown> & { semantics: string }; development_history: null };
export type TechnicalSearch = Record<string, string | string[] | undefined>;
export const TECHNICAL_PAGE_SIZE = 24;
export function technicalId(id: string): boolean { return /^[a-z0-9][a-z0-9-]{0,149}$/.test(id); }
export function technicalQuery(search: TechnicalSearch) {
  const query = new URLSearchParams();
  const scalar = (key: string) => typeof search[key] === 'string' ? (search[key] as string).trim() : '';
  const page = /^[1-9]\d{0,3}$/.test(scalar('page')) ? Number(scalar('page')) : 1;
  const q = scalar('q').slice(0, 100);
  if (q) query.set('q', q);
  if (/^(19\d\d|20\d\d|21\d\d|2200)$/.test(scalar('year')) && Number(scalar('year')) >= 1950) query.set('year', scalar('year'));
  for (const key of ['constructor', 'manufacturer']) if (technicalId(scalar(key))) query.set(key, scalar(key));
  if (scalar('sort') === 'year') query.set('sort', 'year');
  if (scalar('order') === 'desc') query.set('order', 'desc');
  query.set('limit', String(TECHNICAL_PAGE_SIZE));
  query.set('offset', String((page - 1) * TECHNICAL_PAGE_SIZE));
  return { page, query, filtered: [...query.keys()].some(key => !['limit', 'offset'].includes(key)) };
}
export function technicalHref(kind: TechnicalKind, search: TechnicalSearch, page: number) {
  const { query } = technicalQuery(search);
  query.delete('limit'); query.delete('offset');
  if (page > 1) query.set('page', String(page));
  return `/${kind}${query.size ? `?${query}` : ''}`;
}
function envelope<T>(payload: unknown): TechnicalPage<T> {
  const value = payload as Partial<TechnicalPage<T>> | null;
  if (!value || !Array.isArray(value.data) || !Number.isInteger(value.total) || value.total! < 0 || !Number.isInteger(value.limit) || !Number.isInteger(value.offset)) throw new ApiRequestError('contract');
  return value as TechnicalPage<T>;
}
export const technicalList = cache(async (kind: TechnicalKind, query: string) => envelope<TechnicalSummary>(await requestApi(`/api/technical/${kind}?${query}`)));
export const technicalDetail = cache(async (kind: TechnicalKind, id: string, query = '') => {
  if (!technicalId(id)) notFound();
  let payload: unknown;
  try { payload = await requestApi(`/api/technical/${kind}/${encodeURIComponent(id)}${query ? `?${query}` : ''}`); }
  catch (error) { if (error instanceof ApiRequestError && error.status === 404) notFound(); throw error; }
  const record = (payload as { data?: TechnicalDetail } | null)?.data;
  if (!record || record.id !== id || record.kind !== kind || !record.name || !Array.isArray(record.observed_years) || !record.provenance || !record.source_fields) throw new ApiRequestError('contract');
  envelope(record.seasonal_associations); envelope(record.related); envelope(record.drivers); envelope(record.race_results);
  return record;
});
/** A named source record with observed periods and navigable evidence has substance beyond an empty identity stub. */
export function technicalIndexable(record: TechnicalDetail) {
  return record.has_seasonal_evidence && record.observed_years.length > 0 && Boolean(record.provenance.source_locator) && (record.seasonal_associations.total > 0 || record.related.total > 0 || record.drivers.total > 0);
}
