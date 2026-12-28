import 'server-only';
import { cache } from 'react';
import { mediaFor } from '@/components/media/library';
import type { MediaAsset } from '@/components/media/registry';
import { getOptionalArchiveData, type Race } from '@/lib/api';
import { storyPeopleFor } from './editorial-people';
import { storyRaceCoordinates } from './editorial-race-coordinates';

/** One calendar a season for the whole page, however many stories mention it. */
export const seasonCalendar = cache(async (year: number): Promise<Race[]> => (await getOptionalArchiveData<Race>(`/api/seasons/${year}/races?limit=100`)).value ?? []);
/** What a story may show: approved pictures of its own races, then of its people; without them the outline of the circuit where it is decided. */
export const storyArt = cache(async (slug: string): Promise<{ races: { layout: string | null }[]; photos: MediaAsset[]; photo?: MediaAsset; layout: string | null }> => {
  const rows = await Promise.all(storyRaceCoordinates(slug).map(async ([year, round]) => (await seasonCalendar(year)).find(r => r.round === round)));
  const photos = mediaFor([...rows.flatMap(r => r?.external_id ? [{ type: 'race' as const, id: r.external_id }] : []), ...storyPeopleFor(slug).map(([id]) => ({ type: 'driver' as const, id }))]);
  return { races: rows.map(r => ({ layout: r?.external_layout_id ?? null })), photos, photo: photos[0], layout: rows.findLast(r => r?.external_layout_id)?.external_layout_id ?? null };
});
