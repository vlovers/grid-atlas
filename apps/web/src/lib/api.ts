import { parsePublishedArticle, type PublishedArticle } from '@/components/stories/published-article';
export type { PublishedArticle } from '@/components/stories/published-article';
import { notFound } from 'next/navigation';
import { ApiRequestError, optionalEnrichment, requestApi, requestArray } from './api-client';

export type Season = { year: number };
export type Driver = { id: string; name: string; external_id: string };
export type CatalogueEntity = { id: string; name: string; external_id: string; first_season?: number | null; last_season?: number | null; races?: number; wins?: number; titles?: number | null;
  common_name?: string | null; nationality?: string | null; country?: string | null; seasons?: number[] | null; latitude?: number | null; longitude?: number | null; last_layout?: { id: string; length_km: string; turns: number } | null };
export type RaceWinner = { driver_id: string; driver: string; driver_common_name: string | null; constructor_id: string; constructor: string; constructor_common_name: string | null };
export type Race = { id: string; round: number; race_date: string | null; official_name: string; circuit_id: string | null; circuit_name: string | null;
  external_id: string; circuit_common_name: string | null; country: string | null; external_layout_id: string | null; course_length_km: string | null; laps: number | null; winners: RaceWinner[] };
export type RaceProfile = Omit<Race, 'winners'> & { season_year: number; circuit_external_id: string | null; turns: number | null; distance_km: string | null };
export type SeasonSummary = { year: number; races: number; winners: number; circuit_ids: string[]; champion_id: string | null; champion: string | null; champion_external_id: string | null; champion_common_name: string | null; champion_wins: number | null };
export type DriverEntry = { race_id: string; race_external_id: string; season_year: number; round: number; race_date: string | null; official_name: string; circuit_id: string | null; circuit_name: string | null; circuit_common_name: string | null; external_layout_id: string | null;
  constructor_id: string; constructor: string; constructor_common_name: string | null; position_number: number | null; position_text: string; laps: number | null; reason_retired: string | null; shared_car: boolean; pole_position: boolean | null; fastest_lap: boolean | null };
export type Result = { position_display_order: number; position_number: number | null; position_text: string; driver_id: string; driver: string; constructor_id: string; constructor: string; points: string | null; laps: number | null; reason_retired: string | null; shared_car: boolean;
  driver_common_name: string | null; constructor_common_name: string | null; pole_position: boolean | null; fastest_lap: boolean | null };
export async function getData<T>(path: string): Promise<T[]> {
  try { return await requestArray<T>(path); }
  catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) notFound();
    throw error;
  }
}

/** Optional connections preserve an explicit failure state and bounded latency. */
export const getOptionalArchiveData = <T,>(path: string) =>
  optionalEnrichment(() => requestArray<T>(path, { timeoutMs: 2000 }));

/** A missing article is expected; transport errors are not silently swallowed. */
export async function getPublishedArticle(driverId: string, locale: 'uk' | 'en', timeoutMs = 8000): Promise<PublishedArticle | null> {
  const path = `/api/drivers/${driverId}/article?locale=${locale}`;
  try {
    const payload = await requestApi(path, { timeoutMs });
    try {
      if (!payload || typeof payload !== 'object' || !('data' in payload)) throw new Error();
      return parsePublishedArticle(payload.data, locale);
    } catch {
      console.error({ event: 'editorial_api_failed', endpoint: '/api/drivers/:id/article', reason: 'contract' });
      throw new ApiRequestError('contract');
    }
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) return null;
    throw error;
  }
}

/** Optional prose has its own state and a shorter budget than essential records. */
export const getOptionalPublishedArticle = (id: string, locale: 'uk' | 'en') =>
  optionalEnrichment(() => getPublishedArticle(id, locale, 2000));

/** Separate circuit publication boundary; never read draft bundles or client-side approval flags. */
export async function getPublishedCircuitArticle(circuitId: string, locale: 'uk' | 'en', timeoutMs = 8000): Promise<PublishedArticle | null> {
  const path = `/api/circuits/${circuitId}/article?locale=${locale}`;
  try {
    const payload = await requestApi(path, { timeoutMs });
    try {
      if (!payload || typeof payload !== 'object' || !('data' in payload)) throw new Error();
      return parsePublishedArticle(payload.data, locale);
    } catch {
      console.error({ event: 'editorial_api_failed', endpoint: '/api/circuits/:id/article', reason: 'contract' });
      throw new ApiRequestError('contract');
    }
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) return null;
    throw error;
  }
}

/** Optional reader data is bounded; a missing/invalid article never exposes research drafts. */
export const getOptionalPublishedCircuitArticle = (id: string, locale: 'uk' | 'en') =>
  optionalEnrichment(() => getPublishedCircuitArticle(id, locale, 2000));

/** How many records a catalogue holds, for texts that state the size of the archive. */
export async function getCount(path: string): Promise<number> {
  const payload = await requestApi(path) as { total?: unknown };
  return typeof payload.total === 'number' ? payload.total : 0;
}
