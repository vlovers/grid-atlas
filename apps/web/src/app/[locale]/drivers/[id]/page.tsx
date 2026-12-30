import { type ChampionshipRow } from '@/components/championship-table';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import moments from '@/content/driver-moments.json';
import { raceStory } from '@/components/editorial/race-story-data';
import { entitySeo } from '@/lib/entity-seo';
import { driverBiography } from '@/components/editorial/driver-biography-data';
import { getData, getOptionalPublishedArticle, type CatalogueEntity, type DriverEntry } from '@/lib/api';
import { DriverShowcase, type Teammate, type Told } from '@/components/driver/driver-showcase';
import type { DriverProfile, DriverCareer, DriverSeason, DriverSeasonResult } from '@/components/driver/showcase-model';
import type { MediaAsset } from '@/components/media/registry';
import mediaPublication from '@/components/media/publication.json';
import { IdentityFacts, type IdentityDetails } from '@/components/identity-facts';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ id: string; locale: string }>; searchParams: Promise<{ season?: string | string[] }> };
function validId(id: string) { return /^[1-9][0-9]*$/.test(id) && Number(id) <= 2147483647; }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations('UI');
  const { id, locale } = await params;
  if (!validId(id)) return { title: t('driverMissing') };
  return (await entitySeo('drivers', id, locale)).metadata;
}

export default async function DriverProfilePage({ params, searchParams }: Props) {
  const { id, locale: requestedLocale } = await params;
  if (!validId(id)) notFound();
  const locale = requestedLocale === 'en' ? 'en' : 'uk';
  const [profiles, seasons, careers, article, championships, query, identities, entries, teammates] = await Promise.all([
    getData<DriverProfile>(`/api/drivers/${id}`), getData<DriverSeason>(`/api/drivers/${id}/seasons`), getData<DriverCareer>(`/api/drivers/${id}/career?locale=${locale}`),
    getOptionalPublishedArticle(id, locale), getData<ChampionshipRow>(`/api/drivers/${id}/championships`), searchParams, getData<IdentityDetails>(`/api/drivers/${id}/identity`),
    getData<DriverEntry>(`/api/drivers/${id}/entries`), getData<Teammate>(`/api/drivers/${id}/teammates`),
  ]);
  const driver = profiles[0];
  if (!driver) notFound();
  const requested = typeof query.season === 'string' && /^[0-9]{4}$/.test(query.season) ? Number(query.season) : null;
  const year = seasons.find(season => season.year === requested)?.year ?? (seasons.length ? Math.max(...seasons.map(season => season.year)) : null);
  const seasonResults = year === null ? [] : await getData<DriverSeasonResult>(`/api/drivers/${id}/seasons/${year}/results`);
  // Published race stories that name this driver; a story whose edition does not match its text is not read at all.
  const told = (await Promise.all(((moments as unknown as Record<string, [string, number][]>)[driver.name] ?? []).map(async ([race, index]): Promise<Told | null> => {
    const [season, round] = race.split('-').map(Number), entry = entries.find(e => e.season_year === season && e.round === round), section = entry && (await raceStory(season, round))?.story.sections[index];
    return entry && section ? { entry, section } : null;
  }))).filter(x => x !== null);
  // People, teams and circuits of the biography carry canonical identifiers; only then are the three catalogues read.
  const life = await driverBiography(driver.external_id), address = life ? new Map((await Promise.all((['drivers', 'constructors', 'circuits'] as const).map(async kind => (await getData<CatalogueEntity>(`/api/${kind}`)).map(x => [`${kind.slice(0, -1)}:${x.external_id}`, `/${kind}/${x.id}`] as const)))).flat()) : undefined;
  return <DriverShowcase driver={driver} life={life} address={address} career={careers[0] ?? null} seasons={seasons} entries={entries} teammates={teammates} told={told}
    identity={identities[0] && <IdentityFacts identity={identities[0]} locale={locale} />} identityDetails={identities[0]} championships={championships}
    article={article.value} editorialUnavailable={article.status === 'unavailable'} media={mediaPublication.assets as MediaAsset[]} locale={locale}
    selectedSeason={year === null ? undefined : String(year)} seasonResults={seasonResults} />;
}
