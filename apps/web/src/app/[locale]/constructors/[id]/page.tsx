import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Link } from '@/i18n/navigation';
import { ChampionshipTable, type ChampionshipRow } from '@/components/championship-table';
import type { Participation } from '@/components/driver/showcase-model';
import { constructorHistory } from '@/components/editorial/constructor-encyclopedia';
import { EditorialSelect } from '@/components/editorial/select';
import { IdentityFacts, type IdentityDetails } from '@/components/identity-facts';
import { Go, Note, Photo, Section, Stats, kit, photosOf } from '@/components/kit';
import { SectionNav } from '@/components/kit/section-nav';
import { ShowAll } from '@/components/kit/show-all';
import { contemporary, takePhoto } from '@/components/media/choose';
import { MediaCollection } from '@/components/media/collection';
import publication from '@/components/media/publication.json';
import type { MediaAsset } from '@/components/media/registry';
import { ParticipationHistory } from '@/components/participation/history';
import { EntityStoryLinks } from '@/components/stories/entity-story-links';
import { TeamStory, WinShare } from '@/components/team/story';
import styles from '@/components/team/team.module.css';
import { countryName, decimal, number, personName, plural, unit, sentences } from '@/content/names';
import { getData, type SeasonSummary } from '@/lib/api';
import { entitySeo } from '@/lib/entity-seo';
import { routeMetadata, withSocial } from '@/lib/seo';

export const dynamic = 'force-dynamic';
type Profile = { id: string; name: string; external_id: string; result_entries: number; races: number; seasons: number; first_season: number | null; last_season: number | null; wins: number; podium_finishes: number; driver_points: string | null; points_missing: number; poles: number; pole_flags_recorded: number; fastest_laps: number };
type Season = { year: number; races: number; wins: number; podium_finishes: number; driver_points: string | null; points_missing: number };
type DriverRoster = { driver_id: string; driver_name: string; races: number; wins: number };
type ConstructorCareer = {
  summary: { races: number; result_entries: number; winning_races: number };
  participation: Participation[];
  milestones: { first_appearance: { race: { id: string; name: string; year: number } } | null;
    first_win: { race: { id: string; name: string; year: number } } | null };
};
type Lineage = { id: string; subject_id: string; subject_name: string; object_id: string; object_name: string; relation_type: string; effective_year: number | null; source_url: string; source_title: string; source_publisher: string; evidence_note: string };
type Props = { params: Promise<{ id: string; locale: string }>; searchParams: Promise<{ season?: string | string[] }> };
const valid = (id: string) => /^[1-9][0-9]*$/.test(id) && Number(id) <= 2147483647;
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations('UI');
  const { id, locale } = await params;
  if (!valid(id)) return { title: t('constructorMissing') };
  const data = await getData<Profile>(`/api/constructors/${id}`);
  const history = data[0] ? constructorHistory(data[0].external_id) : null;
  // Keep #427's disambiguated identity title and #426's localized historical description.
  const title = (await entitySeo('constructors', id, locale)).title;
  const description = history?.sections[0].body[locale === 'uk' ? 'uk' : 'en'].replace(/\s+/g,' ').slice(0,180).replace(/\s+\S*$/,'');
  const metadata = withSocial(locale, `/constructors/${id}`, { ...routeMetadata(locale,`/constructors/${id}`), title, ...(description ? { description } : {}) });
  return { ...metadata, ...(history ? { openGraph: { ...metadata.openGraph, type: 'article' } } : {}) };
}
const range = (years: readonly number[]) => { const out: number[][] = []; for (const y of [...years].sort((a, b) => a - b)) { const last = out.at(-1); if (last && last[1] >= y - 1) last[1] = y; else out.push([y, y]); } return out.map(([a, b]) => a === b ? a : `${a}–${b}`).join(', '); };
/** Every year a text names, with written spans such as 1950–1953 filled in. */
const named = (text: string) => { const years = new Set<number>(); for (const m of text.matchAll(/\b(1[89]\d\d|20\d\d)(?:\s?[-–—]\s?(1[89]\d\d|20\d\d))?/g)) { const a = Number(m[1]), b = m[2] ? Number(m[2]) : a; for (let y = a; y <= Math.min(b, a + 40); y += 1) years.add(y); } return [...years]; };

export default async function ConstructorProfile({ params, searchParams }: Props) {
  const t = await getTranslations('UI'), { id } = await params, locale = await getLocale() as 'uk' | 'en', uk = locale === 'uk';
  if (!valid(id)) notFound();
  const [profiles, rawSeasons, lineage, careers, identities, championships, summary] = await Promise.all([
    getData<Profile>(`/api/constructors/${id}`), getData<Season>(`/api/constructors/${id}/seasons`), getData<Lineage>(`/api/constructors/${id}/lineage`),
    getData<ConstructorCareer>(`/api/constructors/${id}/career?locale=${locale}`), getData<IdentityDetails>(`/api/constructors/${id}/identity`),
    getData<ChampionshipRow>(`/api/constructors/${id}/championships`), getData<SeasonSummary>('/api/seasons/summary'),
  ]);
  const team = profiles[0], career = careers[0];
  if (!team) notFound();
  const name = String(identities[0]?.fields.common_name ?? '') || team.name, history = constructorHistory(team.external_id), seasons = [...rawSeasons].sort((a, b) => a.year - b.year), titles = new Set(championships.filter(c => c.championship_won).map(c => c.year));
  const participation = (career?.participation ?? []).map(row => ({ ...row, related_name: personName({ name: row.related_name, common_name: row.related_common_name }, locale) }));
  const drivers = [...Map.groupBy(participation, row => row.related_id)].map(([key, rows]) => ({ id: key, name: rows[0].related_name, years: rows.map(r => r.year).sort((a, b) => a - b), races: rows.reduce((n, r) => n + r.races, 0), wins: rows.reduce((n, r) => n + r.winning_races, 0),
    first: [...rows].sort((a, b) => a.year - b.year || a.first_race.round - b.first_race.round)[0].first_race, titles: summary.filter(s => s.champion_id === key && rows.some(r => r.year === s.year)).map(s => s.year) })).sort((a, b) => a.years[0] - b.years[0] || a.name.localeCompare(b.name));
  const ranked = [...drivers].sort((a, b) => b.wins - a.wins || b.races - a.races || a.name.localeCompare(b.name)), winners = ranked.filter(d => d.wins), crowned = [...new Set(drivers.flatMap(d => d.titles))].sort((a, b) => a - b);
  const query = await searchParams, requested = typeof query.season === 'string' && /^\d{4}$/.test(query.season) ? Number(query.season) : null, selected = seasons.find(s => s.year === requested) ?? seasons.at(-1), first = seasons[0];
  const roster = selected ? await getData<DriverRoster>(`/api/constructors/${id}/seasons/${selected.year}/drivers`) : [];
  const points = (value: string | null, missing: number) => `${value === null ? '—' : decimal(value, locale)}${missing > 0 ? ` (${uk ? 'неповні дані' : 'incomplete data'}: ${missing})` : ''}`, format = (value: number) => number(value, locale);
  const shots = photosOf({ type: 'constructor', id: team.external_id }), large = (a: MediaAsset) => a.image.width! >= 1000 && a.image.width! > a.image.height!, cover = shots.find(a => contemporary(a) && large(a)) ?? shots.find(large) ?? shots[0], used = new Set(cover ? [cover.id] : []), country = countryName(identities[0]?.fields.country as string | undefined, locale), years = history?.sections.map(s => named(`${s.title.en}. ${s.body.en}`)) ?? [];
  // a chapter shows a car of a year its text names, never one of another age
  const photos = years.map(list => takePhoto(shots, used, [a => list.includes(a.historical_context.year ?? 0)])), more = shots.filter(a => !used.has(a.id)).length;
  // the tab carries the first year its text names that does not step back before the previous chapter
  let reached = 0; const marks = years.map((list, i) => { const next = list.filter(y => y >= reached).sort((a, b) => a - b)[0]; if (next) reached = next; return next ?? i + 1; });
  const chapter = (s: NonNullable<typeof history>['sections'][number]) => <>{<h3>{s.title[locale]}</h3>}{s.body[locale].split(/\n\n+/).map((p, i) => <p key={i}>{p}</p>)}<p className={styles.cite}>{uk ? 'Джерела' : 'Sources'}: {s.sources.map((x, i) => <span key={x.url}>{i > 0 && ', '}<a href={x.url} rel="noreferrer">{x.publisher}</a></span>)}</p></>;
  const references = history ? [...new Map(history.sections.flatMap(s => s.sources).map(s => [s.url, s])).values()] : [], long = (history?.sections.length ?? 0) > 2 && seasons.length > 1;
  const placed = (year: number) => [...new Set(championships.filter(c => c.year === year).map(c => c.position_text))].join(', ') || '—';
  return <div className={kit.page} data-testid="constructor-dossier">
    <header data-testid="editorial-hero" className={styles.cover} data-plain={!cover || undefined}><div><p className={kit.kick}>{[uk ? 'Команда' : 'Team', country].filter(Boolean).join(', ')}{first && `, ${first.year === seasons.at(-1)!.year ? first.year : `${first.year}–${seasons.at(-1)!.year}`}`}</p><h1>{name}</h1>
      {name !== team.name && <p className={kit.quiet} lang="und" style={{ fontSize: 16 }}>{team.name}</p>}<p>{history ? sentences(history.sections[0].body[locale], history.sections[0].body[locale].length > 700 ? 1 : 2) : uk ? `Архів зберігає ${plural(team.races, locale, ['гонку', 'гонки', 'гонок'], ['', ''])} за участю ${name}.` : `The archive holds ${plural(team.races, locale, ['', '', ''], ['race', 'races'])} with ${name}.`}</p>
      <div className={styles.stats}><Stats testId="statistic-strip" items={[...(titles.size ? [{ value: titles.size, label: unit(titles.size, locale, ['Кубок конструкторів', 'Кубки конструкторів', 'Кубків конструкторів'], ['constructors’ title', 'constructors’ titles']) }] : []),
        { value: format(team.wins), label: unit(team.wins, locale, ['перемога', 'перемоги', 'перемог'], ['win', 'wins']) }, ...(team.poles ? [{ value: format(team.poles), label: unit(team.poles, locale, ['поул', 'поули', 'поулів'], ['pole', 'poles']) }] : []),
        ...(team.podium_finishes ? [{ value: format(team.podium_finishes), label: unit(team.podium_finishes, locale, ['подіум', 'подіуми', 'подіумів'], ['podium', 'podiums']) }] : []), { value: format(team.races), label: unit(team.races, locale, ['гонка', 'гонки', 'гонок'], ['race', 'races']) }, { value: format(team.seasons), label: unit(team.seasons, locale, ['сезон', 'сезони', 'сезонів'], ['season', 'seasons']) }]} /></div></div>
      {cover && <Photo asset={cover} label={name} locale={locale} cover />}</header>
    <SectionNav label={uk ? 'Розділи сторінки' : 'Parts of the page'} top={uk ? 'На початок сторінки' : 'Back to the top'} items={[...(history ? [{ id: 'constructor-history', label: uk ? 'Історія' : 'History' }] : []), ...(drivers.length ? [{ id: 'constructor-archive-portrait', label: uk ? 'Пілоти' : 'Drivers' }] : []), ...(selected ? [{ id: 'constructor-season', label: uk ? 'Сезон' : 'Season' }] : []), { id: 'constructor-archive', label: uk ? 'Усі роки' : 'Every year' }, ...(more ? [{ id: 'photographs', label: uk ? 'Фотографії' : 'Photographs' }] : []), { id: 'constructor-relations', label: uk ? 'Зв’язки' : 'Lineage' }]} />
    {history && <Section id="constructor-history" testId="constructor-history" constructorId={team.external_id} title={!long ? (uk ? 'Історія за назвою' : 'The history behind the name') : team.wins ? (uk ? 'Злети й паузи' : 'Peaks and pauses') : (uk ? 'Історія команди' : 'The story of the team')}>
      {long ? <TeamStory locale={locale} years={years} initial={Math.max(0, years.findIndex(list => list.some(y => titles.has(y))))} seasons={seasons.map(s => ({ year: s.year, wins: s.wins, races: s.races, title: titles.has(s.year) }))}
        chapters={history.sections.map((s, i) => { const photo = photos[i]; return { key: s.id, mark: marks[i], name: s.title[locale], panel: <article id={s.id} data-testid="constructor-history-section" className={styles.panel} data-one={!photo || undefined}><div>{chapter(s)}</div>{photo && <Photo asset={photo} label={name} locale={locale} />}</article> }; })} />
        : <div className={styles.short}>{history.sections.map((s, i) => <article key={s.id} id={s.id} data-testid="constructor-history-section">{chapter(s)}{photos[i] && <Photo asset={photos[i]} label={name} locale={locale} />}</article>)}</div>}
      <Note label={`${uk ? 'Джерела та походження тексту' : 'Sources and provenance'}: ${references.length}`}><ol id="constructor-history-sources">{references.map(s => <li key={s.url}><a href={s.url} rel="noreferrer">{s.title}</a>, {s.publisher}. {uk ? 'Переглянуто' : 'Accessed'} <time dateTime={s.accessed_on}>{s.accessed_on}</time>. {s.locator}</li>)}</ol>
        <p data-testid="constructor-verification">{uk ? `Перевірка за участю ШІ та зіставлення з F1DB ${history.dataset_release}. Назви конструкторів не означають юридичної спадкоємності. Розбіжності джерел і прогалини позначено в тексті.` : `AI-assisted source checks and comparison with F1DB ${history.dataset_release}. Constructor labels do not establish legal succession. Source differences and missing information are identified in the text.`}</p></Note></Section>}
    {drivers.length > 0 && <Section id="constructor-archive-portrait" testId="constructor-archive-portrait" title={winners.length ? (uk ? `Хто приніс ${plural(team.wins, locale, ['перемогу', 'перемоги', 'перемог'], ['', ''])}` : `Who brought the ${plural(team.wins, locale, ['', '', ''], ['win', 'wins'])}`) : (uk ? `Хто виступав за ${name}` : `Who drove for ${name}`)} note={uk ? 'За результатами гонок' : 'From the race results'}>
      {winners.length > 3 && <WinShare locale={locale} drivers={winners.map(d => ({ id: d.id, name: d.name, wins: d.wins, years: range(d.years) }))} />}
      <ol className={styles.top}>{(winners.length ? winners : ranked).slice(0, 8).map(d => <li key={d.id}><b>{winners.length ? d.wins : d.races}</b><h3><Link href={`/drivers/${d.id}`}>{d.name}</Link></h3><p>{winners.length ? '' : `${unit(d.races, locale, ['гонка', 'гонки', 'гонок'], ['race', 'races'])}, `}{range(d.years)}{d.titles.length > 0 && <><br />{uk ? 'чемпіон світу' : 'world champion'}: {d.titles.join(', ')}</>}</p></li>)}</ol>
      {crowned.length > 0 && <p className={kit.caption}>{uk ? 'Титул указано біля команди, за яку чемпіон виступав того сезону, навіть якщо не всі гонки.' : 'A title is shown with every team the champion drove for that season, even for part of it.'}</p>}
      <div data-testid="constructor-driver-history"><Note label={uk ? `Усі пілоти за сезонами: ${drivers.length}` : `All drivers by season: ${drivers.length}`}><table className={kit.rows}><thead><tr><th scope="col">{uk ? 'Пілот' : 'Driver'}</th><th scope="col" data-l>{uk ? 'Сезони' : 'Seasons'}</th><th scope="col">{t('races')}</th><th scope="col" data-l data-wide>{uk ? 'Перша гонка' : 'First race'}</th></tr></thead>
        <tbody>{drivers.map(d => <tr key={d.id}><th scope="row"><Link href={`/drivers/${d.id}`}>{d.name}</Link></th><td data-l>{range(d.years)}</td><td>{d.races}</td><td data-l data-wide><Link href={`/races/${d.first.id}`}>{d.first.year}, {d.first.name}</Link></td></tr>)}</tbody></table></Note></div></Section>}
    {drivers.length === 0 && <Section id="constructor-archive-portrait" testId="constructor-archive-portrait" title={uk ? 'Пілоти' : 'Drivers'}><p>{t('noResults')}</p></Section>}
    {selected && <Section id="constructor-season" title={uk ? `Сезон ${selected.year}` : `The ${selected.year} season`}>
      {seasons.length > 1 && <form method="get" action={`/${locale}/constructors/${id}#constructor-season`} className={styles.picker}><label htmlFor="constructor-season-select">{uk ? 'Сезон' : 'Season'}</label>
        <EditorialSelect id="constructor-season-select" name="season" defaultValue={selected.year}>{[...seasons].reverse().map(s => <option key={s.year} value={s.year}>{s.year}</option>)}</EditorialSelect><button type="submit">{uk ? 'Показати сезон' : 'Show the season'}</button></form>}
      <Stats items={[{ value: selected.races, label: t('races') }, { value: selected.wins, label: t('wins') }, { value: selected.podium_finishes, label: uk ? 'подіуми пілотів' : 'driver podiums' }, { value: placed(selected.year), label: uk ? 'місце в заліку' : 'championship place' }, { value: selected.driver_points === null ? '—' : decimal(selected.driver_points, locale), label: `${uk ? 'очки пілотів за гонки' : 'driver race points'}${selected.points_missing ? ` (${uk ? 'неповні дані' : 'incomplete data'}: ${selected.points_missing})` : ''}` }]} />
      <ul className={styles.roster} aria-label={uk ? 'Пілоти команди в обраному сезоні' : 'Constructor drivers in selected season'}>{roster.map(d => { const row = participation.find(r => r.year === selected.year && r.related_id === d.driver_id); return <li key={d.driver_id}><h3><Link href={`/drivers/${d.driver_id}`}>{row?.related_name ?? d.driver_name}</Link></h3><p className={kit.quiet}>{t('raceWins', { races: d.races, wins: d.wins })}</p>
        {row && <p><Link href={`/races/${row.first_race.id}`}>{row.first_race.name}</Link>{row.last_race.id !== row.first_race.id && <> → <Link href={`/races/${row.last_race.id}`}>{row.last_race.name}</Link></>}</p>}{row && <p><Link className={kit.link} href={`/explorer/constructors/${id}?year=${selected.year}&selected=${d.driver_id}`}>{uk ? 'Усі результати гонок' : 'All race evidence'}</Link></p>}</li>; })}</ul>
      <details className={kit.note} open={requested !== null}><summary>{uk ? 'Склади сусідніх сезонів і зміни в них' : 'Line-ups of the neighbouring seasons and their changes'}</summary><ParticipationHistory kind="constructor" id={team.id} name={name} rows={participation} seasons={seasons.map(s => s.year)} selectedYear={selected.year} locale={locale} /></details></Section>}
    {!selected && <ParticipationHistory kind="constructor" id={team.id} name={name} rows={participation} seasons={[]} locale={locale} />}
    <Section id="constructor-archive" testId="constructor-key-eras" title={uk ? 'Усі роки' : 'Every year'} more={first && <Go href={`/explorer/constructors/${id}?year=${first.year}`}>{uk ? 'Атлас історії' : 'History Atlas'}</Go>}>
      {seasons.length ? <ShowAll total={seasons.length} limit={12} phone={8} more={uk ? `Показати всі сезони: ${seasons.length}` : `Show all seasons: ${seasons.length}`} less={uk ? 'Згорнути' : 'Show fewer'}><table className={kit.rows}><thead><tr><th scope="col">{t('season')}</th><th scope="col">{t('races')}</th><th scope="col">{t('wins')}</th><th scope="col">{t('driverPodiums')}</th><th scope="col">{uk ? 'Залік' : 'Standings'}</th><th scope="col" data-wide>{t('driverPoints')}</th></tr></thead>
        <tbody>{[...seasons].reverse().map(s => <tr key={s.year} data-win={titles.has(s.year) || undefined}><th scope="row"><Link href={`/seasons/${s.year}`}>{s.year}</Link></th><td>{s.races}</td><td>{s.wins || '–'}</td><td>{s.podium_finishes || '–'}</td><td>{placed(s.year)}</td><td data-wide>{points(s.driver_points, s.points_missing)}</td></tr>)}</tbody></table></ShowAll> : <p>{t('noResults')}</p>}
      <div data-testid="constructor-archive-overview"><Note label={uk ? 'Джерела та пояснення статистики' : 'Sources and statistics'}><p>{uk ? 'Гонки та склади наведено за результатами, а не за контрактами чи заявками на весь сезон. Спільні автомобілі можуть мати кількох переможців; гонки конструктора рахуються один раз. Очки пілотів – сума за гонки, окрема від заліку Кубка конструкторів.' : 'Races and line-ups come from results, not contracts or season-long entries. Shared cars can have several winners; a constructor’s race counts once. Driver points are race-result sums, separate from Constructors’ Championship standings.'}</p></Note><p className={kit.caption}><Link href="/sources">{t('sourceLink')}</Link></p></div>
      {identities[0] && <IdentityFacts identity={identities[0]} locale={locale} />}
      <div id="constructor-classifications" tabIndex={-1}><ChampionshipTable rows={championships} locale={locale} kind="constructors" scope="career" /></div></Section>
    <EntityStoryLinks kind="constructor" externalId={team.external_id} locale={locale} />
    <MediaCollection exclude={used} assets={publication.assets as MediaAsset[]} subject={{ type: 'constructor', id: team.external_id }} label={name} locale={locale} />
    <Section id="constructor-relations" title={t('historicalRelations')} note={t('relationsLead')}>{lineage.length ? <ul className={styles.relations}>{lineage.map(edge => <li key={edge.id}><p className={kit.kick}>{t.has(edge.relation_type) ? t(edge.relation_type) : edge.relation_type} {edge.effective_year ?? t('unknownDate')}</p>
      <h3><Link href={`/constructors/${edge.subject_id}`}>{edge.subject_name}</Link> → <Link href={`/constructors/${edge.object_id}`}>{edge.object_name}</Link></h3><p>{edge.evidence_note}</p><p className={styles.cite}><a href={edge.source_url} target="_blank" rel="noopener noreferrer">{t('source')}: {edge.source_title}, {edge.source_publisher}</a></p></li>)}</ul> : <p>{t('noVerifiedRelations')}</p>}
      <Go href="/constructors">{t('allConstructors')}</Go></Section>
  </div>;
}
