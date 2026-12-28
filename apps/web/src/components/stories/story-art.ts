import 'server-only';
import { cache } from 'react';
import { mediaFor } from '@/components/media/library';
import type { MediaAsset } from '@/components/media/registry';
import { getOptionalArchiveData, type Race } from '@/lib/api';
import { storyPeopleFor } from './editorial-people';
import { resolveEditorialRaces } from './editorial-race-resolver';

export type StoryRace = Awaited<ReturnType<typeof resolveEditorialRaces>>[number] & { layout: string | null; external: string | null };
/** What a story may show: approved pictures of its own races, then of its people; without them the outline of the circuit where it is decided. */
export const storyArt = cache(async (slug: string): Promise<{ races: StoryRace[]; photos: MediaAsset[]; photo?: MediaAsset; layout: string | null }> => {
  const found = await resolveEditorialRaces(slug), calendars = new Map(await Promise.all([...new Set(found.filter(r => r.id).map(r => r.year))].map(async year => [year, (await getOptionalArchiveData<Race>(`/api/seasons/${year}/races?limit=100`)).value ?? []] as const)));
  const races = found.map(race => { const row = calendars.get(race.year)?.find(r => r.id === race.id); return { ...race, layout: row?.external_layout_id ?? null, external: row?.external_id ?? null }; });
  const photos = mediaFor([...races.flatMap(r => r.external ? [{ type: 'race' as const, id: r.external }] : []), ...storyPeopleFor(slug).map(([id]) => ({ type: 'driver' as const, id }))]);
  return { races, photos, photo: photos[0], layout: races.findLast(r => r.layout)?.layout ?? null };
});
