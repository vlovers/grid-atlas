import type { ReactNode } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { constructorHistory } from '@/components/editorial/constructor-encyclopedia';
import { editorialCopy } from '@/components/editorial/copy';
import { raceStory } from '@/components/editorial/race-story-data';
import { exploreItems } from '@/components/editorial/site-header';
import { CircuitMap } from '@/components/home/circuit-map';
import { scaleSeasons } from '@/components/home/scale-data';
import { SeasonScale } from '@/components/home/season-scale';
import { Go, Photo, Section, kit, photosOf } from '@/components/kit';
import { Outline, OutlineCredit, outlinePath } from '@/components/kit/outline';
import { TabReader } from '@/components/kit/tabs';
import { editorialStoryPreviews } from '@/components/stories/editorial-previews';
import { isAiReviewedStory } from '@/components/stories/editorial-publication';
import { homeSelection } from '@/content/home-selection';
import { circuitName, countryName, decimal, number, personName, plural, raceTitle, sentences, unit } from '@/content/names';
import { getCount, getData, type CatalogueEntity, type Race, type SeasonSummary } from '@/lib/api';
import { routeMetadata, withSocial } from '@/lib/seo';
import styles from '@/components/home/home.module.css';

export const dynamic = 'force-dynamic';
export const generateMetadata = async () => {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: 'UI' });
  return withSocial(locale, '/', { ...routeMetadata(locale, '/'), title: { absolute: t('metadataTitle') }, description: t('metadataDescription') });
};

const marks: ReactNode[] = [
  <path key="a" d="M0 20h150M0 44h210M0 68h110" stroke="currentColor" strokeWidth="7" />,
  <g key="b"><path d="M30 20L110 48 190 16M30 76L110 48 190 80M30 20L30 76" stroke="var(--mark)" strokeWidth="3" fill="none" />{[[30, 20], [30, 76], [190, 16], [190, 80]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="8" fill="currentColor" />)}<circle cx="110" cy="48" r="13" fill="var(--accent-ink)" /></g>,
  <g key="c" fill="none" strokeWidth="6"><path d="M0 74L30 60 60 66 90 30" stroke="var(--mark)" /><path d="M120 70L150 34 180 40 210 14" stroke="var(--accent-ink)" /></g>,
  <g key="d"><path d="M0 48h70C100 48 100 18 130 18h80M70 48C100 48 100 78 130 78h80" stroke="currentColor" strokeWidth="6" fill="none" /><circle cx="70" cy="48" r="10" fill="var(--accent-ink)" /></g>,
];
const span = (a: number | null | undefined, b: number | null | undefined) => !a ? null : !b || a === b ? String(a) : `${a}–${b}`;

export default async function Home() {
  const locale = await getLocale() as 'uk' | 'en', uk = locale === 'uk', copy = editorialCopy[locale], picks = [homeSelection.lead, ...homeSelection.rivals];
  const [summary, circuits, drivers, constructors, driverCount, constructorCount, calendars] = await Promise.all([
    getData<SeasonSummary>('/api/seasons/summary'), getData<CatalogueEntity>('/api/circuits?limit=100'), getData<CatalogueEntity>('/api/drivers?sort=titles&limit=60'), getData<CatalogueEntity>('/api/constructors?sort=wins&limit=60'),
    getCount('/api/drivers?limit=1'), getCount('/api/constructors?limit=1'),
    Promise.all([...new Set(picks.map(p => p.season))].map(async season => [season, await getData<Race>(`/api/seasons/${season}/races`)] as const)),
  ]);
  const byYear = new Map(calendars), seasons = [...summary].sort((a, b) => a.year - b.year), races = seasons.reduce((n, s) => n + s.races, 0);
  /** A choice is shown only when the archive holds the race and its published story. */
  const told = (await Promise.all(picks.map(async pick => {
    const race = byYear.get(pick.season)?.find(r => r.round === pick.round), section = race && (await raceStory(pick.season, pick.round))?.story.sections[pick.section];
    return race && section ? { race, section, sentences: 'sentences' in pick ? pick.sentences : 2, title: raceTitle({ ...race, season_year: pick.season }, locale), photo: photosOf({ type: 'race', id: race.external_id })[0], lead: pick === homeSelection.lead } : null;
  }))).filter(x => x !== null), lead = told.find(x => x.lead), rivals = told.filter(x => !x.lead);
  const pick = <T extends { external_id: string }>(rows: T[], ids: readonly string[]) => { const found = ids.flatMap(id => rows.find(r => r.external_id === id) ?? []); return found.length ? found : rows.slice(0, ids.length); };
  const legends = pick(drivers, homeSelection.drivers), chosen = pick(constructors, homeSelection.constructors), teams = await Promise.all(chosen.map(async team => ({ team, history: constructorHistory(team.external_id), photo: photosOf({ type: 'constructor', id: team.external_id }).find(a => a.image.width! > a.image.height!), seasons: await getData<{ year: number; wins: number }>(`/api/constructors/${team.id}/seasons`) })));
  const circuitLabel = (c: CatalogueEntity) => circuitName({ external_id: c.external_id, common_name: c.common_name, name: c.name }, locale), last = (c: CatalogueEntity) => outlinePath(c.last_layout?.id) ? c.last_layout!.id : null;
  const scale = scaleSeasons(summary, circuits, locale);
  const mapped = circuits.filter(c => c.latitude != null && c.longitude != null && (c.races ?? 0) > 0).map(c => ({ id: c.id, name: circuitLabel(c), country: countryName(c.country, locale), lat: c.latitude!, lon: c.longitude!, races: c.races ?? 0, decades: [...new Set((c.seasons ?? []).map(y => Math.floor(y / 10) * 10))], layout: last(c),
    text: `${[countryName(c.country, locale), plural(c.races ?? 0, locale, ['гонка', 'гонки', 'гонок'], ['race', 'races']), span(c.first_season, c.last_season)].filter(Boolean).join(', ')}.${c.last_layout ? ` ${uk ? 'Довжина кола' : 'Lap'}: ${decimal(c.last_layout.length_km, locale)} ${uk ? 'км' : 'km'}.` : ''}` })).sort((a, b) => a.name.localeCompare(b.name, locale));
  const most = Math.max(1, ...teams.flatMap(x => x.seasons.map(s => s.wins))), first = seasons[0]?.year ?? 1950, years = seasons.length;
  const examples = [legends.find(d => d.external_id === homeSelection.examples.drivers), chosen.find(c => c.external_id === homeSelection.examples.constructors), circuits.find(c => c.external_id === homeSelection.examples.circuits)];
  const tries = [...examples.map((row, i) => row && { href: `/${['drivers', 'constructors', 'circuits'][i]}/${row.id}`, label: i === 0 ? personName(row, locale) : i === 1 ? row.common_name ?? row.name : circuitLabel(row) }), summary.some(s => s.year === homeSelection.examples.season) && { href: `/seasons/${homeSelection.examples.season}`, label: String(homeSelection.examples.season) }].filter(x => !!x);
  const picture = (x: (typeof told)[number], width = 9, frame: 'home-lead' | 'home-big' | 'home-rest' = 'home-rest') => x.photo ? <Photo asset={x.photo} label={x.title} locale={locale} frame={frame} card sizes={frame === 'home-rest' ? '(max-width: 700px) 36vw, 18vw' : '(max-width: 700px) 100vw, 55vw'} /> : <Outline layout={x.race.external_layout_id} width={width} />;
  const card = (x: (typeof told)[number], big: boolean) => <article key={x.race.id} className={big ? styles.big : undefined}><div className={styles.image}>{picture(x, 9, big ? 'home-big' : 'home-rest')}</div><Link href={`/races/${x.race.id}`}><p className={kit.kick}>{x.title}</p><h3>{x.section.title[locale]}</h3><p data-lede={!big || undefined}>{sentences(x.section.body[locale], x.sentences)}</p></Link></article>;

  return <div data-testid="atlas-home">
    <section className={styles.first} data-testid="editorial-hero" aria-labelledby="home-title">
      <div className={styles.say}><h1 id="home-title">{copy.homeTitle}</h1>
        <p>{copy.homeLead}{years > 0 && ` ${uk ? `${plural(years, locale, ['сезон', 'сезони', 'сезонів'], ['', ''])}, ${number(races, locale)} Гран-прі, ${plural(driverCount, locale, ['пілот', 'пілоти', 'пілотів'], ['', ''])}.` : `${plural(years, locale, ['', '', ''], ['season', 'seasons'])}, ${plural(races, locale, ['', '', ''], ['Grand Prix', 'Grands Prix'])}, ${plural(driverCount, locale, ['', '', ''], ['driver', 'drivers'])}.`}`}</p>
        <form className={styles.find} action={`/${locale}/search`} role="search"><input name="q" type="search" maxLength={100} aria-label={uk ? 'Пошук в архіві' : 'Search the archive'} placeholder={uk ? 'Пілот, траса, рік' : 'Driver, circuit, year'} /><button type="submit">{uk ? 'Знайти' : 'Search'}</button></form>
        {tries.length > 0 && <p className={styles.try}>{uk ? 'Наприклад:' : 'For example:'}{tries.map(x => <Link key={x.href} href={x.href}>{x.label}</Link>)}</p>}</div>
      {lead && <div data-testid="home-lead-story"><div className={styles.picture}>{picture(lead, 7, 'home-lead')}</div><div className={styles.leadText}><div><p className={kit.kick}>{lead.title}</p><h2>{lead.section.title[locale]}</h2></div><div><p>{sentences(lead.section.body[locale], 2)}</p><Go href={`/races/${lead.race.id}#race-story`}>{uk ? 'Читати історію' : 'Read the story'}</Go></div></div></div>}
    </section>
    <div className={kit.page} style={{ paddingTop: 0 }}>
      {scale.length > 0 && <Section id="atlas-seasons" title={uk ? `${plural(years, locale, ['сезон', 'сезони', 'сезонів'], ['', ''])} на одній шкалі` : `${plural(years, locale, ['', '', ''], ['season', 'seasons'])} on one scale`} more={<Go href="/seasons">{uk ? 'Усі сезони' : 'All seasons'}</Go>}><SeasonScale seasons={scale} initial={scale.some(s => s.year === homeSelection.season) ? homeSelection.season : scale.at(-1)!.year} locale={locale} open={uk ? 'Відкрити сезон' : 'Open the season'} /></Section>}
      {rivals.length > 0 && <Section id="front-page" title={uk ? 'Коли все вирішує суперник' : 'When a rival decides it all'} more={<Go href="/races">{uk ? 'Усі Гран-прі' : 'All Grands Prix'}</Go>}><div className={styles.col}>{card(rivals[0], true)}<div className={styles.rest}>{rivals.slice(1).map(x => card(x, false))}</div></div></Section>}
      {legends.length > 0 && <Section id="home-drivers" title={uk ? 'Легендарні пілоти' : 'Legendary drivers'} more={<Go href="/drivers">{uk ? `Усі ${number(driverCount, locale)}` : `All ${number(driverCount, locale)}`}</Go>}><ol className={styles.faces}>{legends.map(d => { const photo = photosOf({ type: 'driver', id: d.external_id }).find(a => !told.some(x => x.photo?.id === a.id)); return <li key={d.id}><div className={styles.face}>{photo ? <Photo asset={photo} label={personName(d, locale)} locale={locale} frame="home-face" card sizes="(max-width: 1100px) 42vw, 17vw" /> : <b aria-hidden="true">{d.wins ?? 0}<small>{unit(d.wins ?? 0, locale, ['перемога', 'перемоги', 'перемог'], ['win', 'wins'])}</small></b>}</div>
        <h3><Link href={`/drivers/${d.id}`}>{personName(d, locale)}</Link></h3><p>{[d.titles && plural(d.titles, locale, ['титул', 'титули', 'титулів'], ['title', 'titles']), plural(d.wins ?? 0, locale, ['перемога', 'перемоги', 'перемог'], ['win', 'wins'])].filter(Boolean).join(', ')}<br />{span(d.first_season, d.last_season)}</p></li>; })}</ol></Section>}
    </div>
    {mapped.length > 0 && <CircuitMap locale={locale} circuits={mapped} title={uk ? `${plural(mapped.length, locale, ['траса', 'траси', 'трас'], ['', ''])} світу` : `${plural(mapped.length, locale, ['', '', ''], ['circuit', 'circuits'])} of the world`} />}
    <div className={kit.page} style={{ paddingTop: 0 }}>
      {teams.length > 0 && <Section id="home-constructors" testId="featured-constructors" title={uk ? 'Команди та їхні найкращі роки' : 'Teams and their best years'} more={<Go href="/constructors">{uk ? `Усі ${constructorCount}` : `All ${constructorCount}`}</Go>}><div className={styles.teams}><TabReader id="home-team" label={uk ? 'Команди' : 'Teams'} items={teams.map(({ team, history, photo, seasons: list }) => ({ key: team.id, mark: team.common_name ?? team.name,
        name: <svg viewBox={`0 0 ${Math.max(1, years) * 5} 42`} preserveAspectRatio="none" aria-hidden="true"><rect y="41" width={years * 5} height="1" fill="var(--mark)" />{list.map(s => <rect key={s.year} x={(s.year - first) * 5} y={41 - s.wins / most * 40} width="3.6" height={s.wins / most * 40} fill="currentColor" />)}</svg>,
        panel: <>{photo && <Photo asset={photo} label={team.name} locale={locale} />}<h3>{history?.sections[0].title[locale] ?? team.common_name ?? team.name}</h3>{history && <p>{sentences(history.sections[0].body[locale], 3)}</p>}<p className={`${kit.quiet} ${kit.small}`}>{[plural(team.wins ?? 0, locale, ['перемога', 'перемоги', 'перемог'], ['win', 'wins']), team.titles ? plural(team.titles, locale, ['Кубок конструкторів', 'Кубки конструкторів', 'Кубків конструкторів'], ['constructors’ title', 'constructors’ titles']) : null, span(team.first_season, team.last_season)].filter(Boolean).join(', ')}</p><Go href={`/constructors/${team.id}`}>{uk ? 'Історія команди' : 'The story of the team'}</Go></> }))} /></div></Section>}
      <Section id="home-stories" title={uk ? 'Одна гонка, один вибір' : 'One race, one choice'} more={<Go href="/stories">{uk ? 'Усі історії' : 'All stories'}</Go>}><ul className={kit.more}>{editorialStoryPreviews.filter(x => isAiReviewedStory(x.slug)).map(x => <li key={x.slug}><Link href={`/stories/moments/${x.slug}`}><h3>{x[locale].title}</h3><p>{sentences(x[locale].summary, 2)}</p></Link></li>)}</ul></Section>
      <Section id="home-explore" title={uk ? 'Досліджуйте по-своєму' : 'Explore it your way'}><div className={styles.tools}>{exploreItems(locale).map((x, i) => <Link key={x.href} href={x.href}><svg viewBox="0 0 220 96" aria-hidden="true">{marks[i]}{i === 0 && <path d="M0 20h40M0 44h70M0 68h24" stroke="var(--accent-ink)" strokeWidth="7" />}</svg><h3>{x.label}</h3><p>{x.note}</p></Link>)}</div></Section>
      <p className={kit.caption} style={{ marginTop: 48 }}><OutlineCredit layouts={[lead?.race.external_layout_id, ...circuits.map(last)]} locale={locale} />{' '}<Link href="/sources">{uk ? 'Джерела даних' : 'Data sources'}</Link></p>
    </div>
  </div>;
}
