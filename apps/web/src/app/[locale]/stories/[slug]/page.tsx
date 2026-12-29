import { EditorialSelect } from '@/components/editorial/select';
import { glossary } from '@/content/glossary';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { releasePilot, journeyYears, selectedYear } from '@/components/stories/release-model';
import { resolveReleaseDriver, releaseResults } from '@/components/stories/release-data';
import { getOptionalArchiveData, getOptionalPublishedArticle, type Race } from '@/lib/api';
import { teamEras, timeMachinePath } from '@/components/driver/showcase-model';
import { PublishedChapters } from '@/components/stories/published-chapters';
import { CareerMap } from '@/components/atlas/career-map';
import { routeMetadata, withSocial, pageStructuredData, serializeJsonLd, siteOrigin } from '@/lib/seo';
import { raceStory } from '@/components/editorial/race-story-data';
import { Go, Note, Photo, Section, Stats, kit, photosOf } from '@/components/kit';
import { Outline, OutlineCredit } from '@/components/kit/outline';
import { SectionNav } from '@/components/kit/section-nav';
import tools from '@/components/kit/tools.module.css';
import { knownName } from '@/content/known-name';
import { grandPrix, sentences, yearRanges } from '@/content/names';
import { Link } from '@/i18n/navigation';
import styles from '@/components/stories/story.module.css';
export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<{ year?: string | string[] }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: raw, slug } = await params, locale = raw === 'en' ? 'en' : 'uk';
  if (!releasePilot(slug)) notFound();
  const data = await resolveReleaseDriver(slug, locale);
  if (!data) return { ...routeMetadata(locale, `/stories/${slug}`, true), title: locale === 'uk' ? 'Записи недоступні' : 'Records unavailable' };
  const uk = locale === 'uk';
  return withSocial(locale, `/stories/${slug}`, { ...routeMetadata(locale, `/stories/${slug}`),
    title: `${data.profile.name} — ${uk ? 'історія в протоколах' : 'a journey through the records'}`,
    description: uk ? `${data.profile.name}: сезони, конструктори й гонки за перевірюваними записами архіву.` : `${data.profile.name}: seasons, constructors and races through traceable archive records.` });
}
export default async function DriverStory({ params, searchParams }: Props) {
  const { locale: raw, slug } = await params, locale = raw === 'en' ? 'en' : 'uk', uk = locale === 'uk';
  const pilot = releasePilot(slug);
  if (!pilot) notFound();
  const data = await resolveReleaseDriver(slug, locale);
  if (!data) return <section className={kit.page}><h1 className={kit.h1}>{uk ? 'Записи недоступні' : 'Records unavailable'}</h1><p>{uk ? 'Канонічного пілота немає в поточному імпорті. Жодних історичних даних не підставлено.' : 'The canonical driver is absent from this import. No historical records have been substituted.'}</p><Go href="/stories">{uk ? 'Історії пілотів' : 'Driver stories'}</Go></section>;
  const { profile: driver, career } = data;
  const years = [...new Set(career.participation.map(r => r.year))].sort((a, b) => a - b);
  const query = await searchParams, featured = journeyYears(pilot, career.participation);
  const year = selectedYear(query.year, years), eras = teamEras(career.participation);
  const [editorial, records, selectedRecords, peer] = await Promise.all([
    getOptionalPublishedArticle(driver.id, locale),
    Promise.all(pilot.races.filter(p => years.includes(p.year)).map(async pick => ({ pick, rows: (await releaseResults(driver.id, pick.year)).filter(r => r.round === pick.round) }))),
    year === null ? Promise.resolve([]) : releaseResults(driver.id, year),
    resolveReleaseDriver(pilot.peer, locale),
  ]);
  const article = editorial.value;
  const related = peer && career.participation.some(r => r.year === pilot.peerYear) && peer.career.participation.some(r => r.year === pilot.peerYear) ? peer : null;
  const first = career.milestones.first_appearance?.race;
  const selected = career.participation.filter(r => r.year === year);
  const compare = timeMachinePath(driver.id, years), origin = siteOrigin();
  const labels = { years: uk ? 'Сезони кар’єри' : 'Career seasons', entries: uk ? 'Результати гонок' : 'Race results', wins: glossary[locale].wins, races: uk ? 'Зафіксовані гонки' : 'Recorded races' };
  // The story of a race is its own published text; here only its headline and opening lines lead to it.
  const told = await Promise.all(records.filter(r => r.rows.length > 0).map(async ({ pick, rows }) => ({ pick, rows, section: (await raceStory(pick.year, pick.round))?.story.sections[0], race: (await getOptionalArchiveData<Race>(`/api/seasons/${pick.year}/races?limit=100`)).value?.find(r => r.id === rows[0].race_id) })));
  const name = knownName('driver', driver.name, locale), team = (value: string) => knownName('constructor', value, locale);
  const [cover, ...photos] = photosOf({ type: 'driver', id: slug });
  return <div className={kit.page} data-testid="driver-story">
    {editorial.status === 'unavailable' && <p role="status" className={tools.notice}>{uk ? 'Редакційний матеріал тимчасово недоступний. Архівні записи залишаються доступними.' : 'Editorial content is temporarily unavailable. Archive records remain available.'}</p>}
    {origin && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageStructuredData(origin, locale, [{ name: 'Grid Atlas', path: '/' }, { name: uk ? 'Історії пілотів' : 'Driver stories', path: '/stories' }, { name: driver.name, path: `/stories/${slug}` }], pilot.prompt[locale])) }} />}
    <header className={cover ? styles.cover : tools.top}><div><p className={kit.kick}><a href={`/${locale}/stories`}>{uk ? 'Історії пілотів' : 'Driver stories'}</a></p><h1 className={kit.h1}>{name}</h1><p className={kit.lead}>{pilot.prompt[locale]}</p>
      <Stats items={[{ value: career.summary.races, label: labels.races }, { value: career.summary.winning_races, label: labels.wins }, { value: years.length, label: labels.years }]} />
      {first && <p className={kit.caption} style={{ fontSize: 16 }}>{uk ? 'Перша гонка в архіві' : 'First race in the archive'}: <Link className={kit.link} href={`/races/${first.id}`}>{first.name}{!first.name.includes(String(first.year)) && `, ${first.year}`}</Link></p>}</div>{cover && <Photo asset={cover} label={driver.name} locale={locale} cover />}</header>
    <SectionNav label={uk ? 'Розділи історії' : 'Story chapters'} items={[['story-races', uk ? 'Гонки' : 'Races'], ['story-seasons', uk ? 'Сезони' : 'Seasons'], ['story-teams', uk ? 'Команди' : 'Constructors'], ['story-connections', uk ? 'Зв’язки' : 'Connections'], ['story-context', uk ? 'Джерела' : 'Sources']].map(([id, label]) => ({ id, label }))} />
    <Section id="story-races" title={uk ? 'Чотири гонки цієї кар’єри' : 'Four races of this career'}>
      <div className={styles.shelf} data-count={told.length}>{told.map(({ pick, rows, section, race }) => <article key={`${pick.year}:${pick.round}`}><div className={styles.art}><Outline layout={race?.external_layout_id} /></div>
        <p>{race ? `${grandPrix({ ...race, season_year: pick.year }, locale)} ` : ''}{rows.map(r => `${pick.year}, ${team(r.constructor_name)}: ${/^\d+$/.test(r.position_text) ? (uk ? `${r.position_text} місце` : `P${r.position_text}`) : r.position_text}`).join('; ')}</p><h3><Link href={`/races/${rows[0].race_id}`}>{section?.title[locale] ?? rows[0].race_name}</Link></h3>{section && <p>{sentences(section.body[locale], 2)}</p>}</article>)}</div>
      {!told.length && <p>{uk ? 'Обраних гоночних записів у цьому імпорті немає.' : 'The selected race records are absent from this import.'}</p>}
    </Section>
    <Section id="story-seasons" title={uk ? 'Сезон за сезоном' : 'Season by season'}>
      <nav className={kit.chips} aria-label={uk ? 'Обрані сезони' : 'Selected seasons'}>{featured.map(y => <a key={y} href={`?year=${y}#story-seasons`} aria-current={year === y ? 'true' : undefined}>{y}</a>)}</nav>
      {years.length > 0 && <form action={`/${locale}/stories/${slug}#story-seasons`} className={styles.pickYear}><label htmlFor="story-year">{uk ? 'Будь-який зафіксований сезон' : 'Any observed season'}</label><EditorialSelect id="story-year" name="year" defaultValue={year ?? undefined}>{years.map(y => <option key={y} value={y}>{y}</option>)}</EditorialSelect><button type="submit" className={tools.go}>{uk ? 'Показати' : 'Explore'}</button></form>}
      {year !== null && <div className={styles.season} data-testid="story-selected-season"><strong>{year}</strong><div><p>{labels.races}: {new Set(selectedRecords.map(r => r.race_id)).size}. {labels.entries}: {selected.reduce((n, r) => n + r.result_entries, 0)}</p>
        {selected.map(row => <p key={row.related_id}><Link href={`/constructors/${row.related_id}`}>{team(row.related_name)}</Link>, <a href={`/${locale}/atlas?kind=driver&id=${driver.id}&year=${year}&selected=${row.related_id}`}>{uk ? 'Відкрити зв’язок в Атласі' : 'Open connection in Atlas'}</a></p>)}<Go href={`/seasons/${year}`}>{uk ? 'Усі гонки сезону' : 'All season races'}</Go></div></div>}
      {!years.length && <p>{uk ? 'Немає імпортованих сезонів.' : 'No imported seasons.'}</p>}
    </Section>
    <Section id="story-teams" title={uk ? 'Роки та конструктори' : 'Years and constructors'} note={eras.map(era => `${team(era.name)}, ${yearRanges(era.years)}`).join('; ')}>
      <CareerMap rows={career.participation} driverId={driver.id} locale={locale} />
      <p className={kit.caption}>{uk ? 'Команди показано за результатами гонок. Дані не визначають термінів контрактів.' : 'Teams are drawn from race results. These records do not establish contract dates.'}</p>
      {photos.length > 0 && <div className={styles.pair}>{photos.slice(0, 3).map(photo => <Photo key={photo.id} asset={photo} label={driver.name} locale={locale} frame="gallery" />)}</div>}
    </Section>
    <Section id="story-connections" title={uk ? 'Один сезон, дві траєкторії' : 'One season, two trajectories'} className={styles.context}>
      {related ? <><p>{name} {uk ? 'і' : 'and'} {knownName('driver', related.profile.name, locale)}, {pilot.peerYear}. {uk ? 'Спільний сезон сам по собі не є доказом історичного суперництва.' : 'Sharing a season does not itself establish a historical rivalry.'}</p><Go href={`/drivers/${related.profile.id}?season=${pilot.peerYear}#driver-career`}>{knownName('driver', related.profile.name, locale)}</Go></> : <p>{uk ? 'Для іншої перспективи потрібні записи обох пілотів за той самий сезон.' : 'Another perspective requires observed records for both drivers in the same season.'}</p>}
      <nav className={tools.links} aria-label={uk ? 'Інструменти' : 'Tools'}>{year !== null && <a href={`/${locale}/atlas?kind=driver&id=${driver.id}&year=${year}`}>{uk ? 'Атлас історії' : 'History Atlas'}</a>}{compare && <a href={`/${locale}${compare}`}>{uk ? 'Перший і останній сезони в Машині часу' : 'First and last seasons in Time Machine'}</a>}<a href={`/${locale}/drivers/${driver.id}`}>{uk ? 'Повний профіль' : 'Full profile'}: {name}</a></nav>
    </Section>
    <Section id="story-context" title={uk ? 'Історія, яку можна перевірити' : 'History you can trace'}>
      {article ? <PublishedChapters article={article} locale={locale} /> : <p data-testid="story-editorial-empty">{uk ? 'Схваленої біографії цією мовою ще немає. Гонки, сезони та зв’язки вище від неї не залежать.' : 'No approved biography is available in this language yet. The races, seasons and connections above do not depend on it.'}</p>}
      <Note label={uk ? 'Походження та межі архіву' : 'Archive provenance and limitations'}><p>{career.attribution}, <a className={kit.link} href={career.source_url} rel="noreferrer">{career.source_slug}</a></p><ul>{career.observations.map(o => <li key={`${o.release_tag}:${o.artifact_name}`}><strong>{o.release_tag}</strong>, {o.artifact_name} <code>{o.sha256}</code></li>)}</ul><p>{uk ? 'Пропущені записи не доводять відсутності участі. Кількість результатів не дорівнює офіційним стартам; очки імпортованих рядків не є чемпіонатним заліком.' : 'Missing records do not prove nonparticipation. Result counts are not official starts; imported result-row points are not championship standings.'}</p><p><OutlineCredit layouts={told.map(x => x.race?.external_layout_id)} locale={locale} /></p><p><Link className={kit.link} href="/sources">{uk ? 'Джерела даних' : 'Data sources'}</Link></p></Note>
    </Section>
  </div>;
}
