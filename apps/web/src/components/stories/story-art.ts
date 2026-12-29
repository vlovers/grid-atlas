import 'server-only';
import { cache } from 'react';
import { storyPhotos } from '@/components/media/choose';
import { publishedMedia } from '@/components/media/library';
import type { MediaAsset } from '@/components/media/registry';
import { getOptionalArchiveData, type Race } from '@/lib/api';
import { editorialStoryPreviews } from './editorial-previews';
import { storyPeopleFor } from './editorial-people';
import { storyRaceCoordinates } from './editorial-race-coordinates';

/** One calendar a season for the whole page, however many stories mention it. */
export const seasonCalendar = cache(async (year: number): Promise<Race[]> => (await getOptionalArchiveData<Race>(`/api/seasons/${year}/races?limit=100`)).value ?? []);
/** What a story may show: approved pictures of its own races, then of its people; without them the outline of the circuit where it is decided. */
export const storyArt = cache(async (slug: string): Promise<{ races: { layout: string | null }[]; photos: MediaAsset[]; photo?: MediaAsset; layout: string | null }> => {
  const rows = await Promise.all(storyRaceCoordinates(slug).map(async ([year, round]) => (await seasonCalendar(year)).find(r => r.round === round)));
  const years = [...storyRaceCoordinates(slug).map(([year]) => year), ...(editorialStoryPreviews.find(s => s.slug === slug)?.year.match(/\d{4}/g) ?? []).map(Number)];
  const photos = storyPhotos(publishedMedia(), { people: storyPeopleFor(slug).map(([id]) => id), races: rows.flatMap(r => r?.external_id ? [r.external_id] : []), years });
  return { races: rows.map(r => ({ layout: r?.external_layout_id ?? null })), photos, photo: photos[0], layout: rows.findLast(r => r?.external_layout_id)?.external_layout_id ?? null };
});
