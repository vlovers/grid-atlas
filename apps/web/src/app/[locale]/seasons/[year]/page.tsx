import type { CSSProperties } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Link } from '@/i18n/navigation';
import type { ChampionshipRow } from '@/components/championship-table';
import { linked } from '@/components/editorial/season-history';
import { seasonDescription, seasonHistory, seasonNeighbours } from '@/components/editorial/season-encyclopedia';
import { SeasonStories } from '@/components/editorial/season-stories';
import { Go, Note, Photo, Section, Stats, kit, photosOf } from '@/components/kit';
import { Outline, OutlineCredit, outlinePath } from '@/components/kit/outline';
import { SectionNav } from '@/components/kit/section-nav';
import { TabReader } from '@/components/kit/tabs';
import { TitleFight, type FightDriver } from '@/components/season/title-fight';
import styles from '@/components/season/season.module.css';
import { circuitIdOfLayout, circuitName, decimal, grandPrix, longDate, personName, plural } from '@/content/names';
import { getData, type Race } from '@/lib/api';
import { seasonIsProvisional } from '@/lib/season-status';

type Lineup = { constructor_id: string; constructor_name: string; driver_id: string; driver_name: string; races: number; wins: number };
type Entry = { round: number; driver_id: string; driver: string; driver_common_name: string | null; constructor: string; position_number: number | null; position_text: string; points: string | null };
type Props = { params: Promise<{ year: string }> };
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props) {
  const t = await getTranslations('UI'), { year } = await params, description = seasonDescription(Number(year), await getLocale());
  return { title: t('seasonTitle', { year }), ...(description ? { description } : {}) };
}

/** `Гран-прі Великої Британії` becomes БРИ, `Dutch Grand Prix` DUT: enough to find a round on the axis. */
const shortCode = (name: string) => (name.replace(/Гран-прі |ГП |Grand Prix| GP$/g, '').trim().split(' ').at(-1) || name).slice(0, 3).toLocaleUpperCase('uk');

export default async function SeasonPage({ params }: Props) {
  const t = await getTranslations('UI'), { year } = await params, y = Number(year);
  if (!/^[0-9]{4}$/.test(year) || y < 1950 || y > 2200) notFound();
  await getData<{ year: number }>(`/api/seasons/${year}`);
  const [calendar, lineups, drivers, teams, entries] = await Promise.all([
    getData<Race>(`/api/seasons/${year}/races?limit=100`), getData<Lineup>(`/api/seasons/${year}/lineups`),
    getData<ChampionshipRow>(`/api/seasons/${year}/standings/drivers`), getData<ChampionshipRow>(`/api/seasons/${year}/standings/constructors`), getData<Entry>(`/api/seasons/${year}/results`),
  ]);
  const locale = await getLocale() as 'uk' | 'en', uk = locale === 'uk', races = [...calendar].sort((a, b) => a.round - b.round), provisional = seasonIsProvisional(y, [...drivers, ...teams]);
  const history = seasonHistory(y), { earlier, later } = seasonNeighbours(y), rows = Map.groupBy(entries, e => e.driver_id);
  const name = (row: ChampionshipRow) => personName({ name: row.entity_name ?? '—', common_name: row.entity_common_name }, locale), teamName = (row: ChampionshipRow) => row.entity_common_name ?? row.entity_name ?? '—';
  const prix = (race: Race) => grandPrix({ ...race, season_year: y }, locale).replace(/^Гран-прі (?=\S)/, uk ? 'ГП ' : '').replace(/ Grand Prix$/, ' GP'), place = (race: Race) => circuitName({ external_id: circuitIdOfLayout(race.external_layout_id), common_name: race.circuit_common_name, name: race.circuit_name ?? '' }, locale);
  const won = (race: Race) => race.winners.map(w => personName({ name: w.driver, common_name: w.driver_common_name }, locale)).join(' / ');
  const first = drivers.find(d => d.championship_won) ?? drivers[0], cup = teams.find(d => d.championship_won), run = races.filter(r => r.winners.length), winners = new Set(run.flatMap(r => r.winners.map(w => w.driver_id)));
  // The running total holds the points of the races themselves, exactly as awarded that day.
  const fight: FightDriver[] = drivers.filter(d => d.entity_id && rows.has(d.entity_id)).slice(0, 12).map(d => { let sum = 0; const own = rows.get(d.entity_id!)!, full = name(d);
    return { id: d.entity_id!, name: full, short: full.split(' ').at(-1)!, total: run.map(r => (sum += own.filter(e => e.round === r.round).reduce((a, e) => a + Number(e.points ?? 0), 0))) }; }).filter(d => d.total.at(-1)! > 0);
  const differs = drivers.slice(0, 3).some(d => { const f = fight.find(x => x.id === d.entity_id); return f && Math.abs(f.total.at(-1)! - Number(d.championship_points)) > .01; });
  const address = new Map([...lineups.flatMap(row => [[`driver:${row.driver_name}`, `/drivers/${row.driver_id}`], [`constructor:${row.constructor_name}`, `/constructors/${row.constructor_id}`]] as const),
    ...races.map(race => [`circuit:${race.circuit_name}`, `/circuits/${race.circuit_id}`] as const)]);
  // the registry knows photographs of races; a season shows those of its own rounds
  const [cover, ...photos] = races.flatMap(r => photosOf({ type: 'race', id: r.external_id })), drawn = races.filter(r => outlinePath(r.external_layout_id)), references = history ? [...new Map(history.sections.flatMap(s => s.sources).map(s => [s.url, s])).values()] : [];
  const field = [...Map.groupBy(lineups, l => l.constructor_id)], title = t('seasonTitle', { year });
  const matrix = (list: ChampionshipRow[]) => <table className={styles.matrix}><thead><tr><th scope="col" style={{ textAlign: 'left' }}>{t('driver')}</th>{run.map(r => <th key={r.id} scope="col"><abbr title={prix(r)} style={{ textDecoration: 'none' }}>{shortCode(prix(r))}</abbr></th>)}</tr></thead>
    <tbody>{list.filter(d => d.entity_id && rows.has(d.entity_id)).map(d => <tr key={d.position_display_order}><th scope="row"><Link href={`/drivers/${d.entity_id}`}>{name(d)}</Link></th>{run.map(r => { const e = rows.get(d.entity_id!)!.filter(x => x.round === r.round).sort((a, b) => (a.position_number ?? 99) - (b.position_number ?? 99))[0];
      return e?.position_number ? <td key={r.id} data-p={e.position_number}>{e.position_number}</td> : e && !['DNS', 'DNQ', 'DNPQ', 'DNP', 'EX'].includes(e.position_text) ? <td key={r.id} data-x title={e.position_text}>×</td> : <td key={r.id} />; })}</tr>)}</tbody></table>;
  const standing = (list: ChampionshipRow[], kind: 'drivers' | 'constructors') => { const top = Math.max(1, ...list.map(r => Number(r.championship_points)));
    return <div data-testid={`championship-${kind}-season`}><h3>{kind === 'drivers' ? (uk ? 'Пілоти' : 'Drivers') : (uk ? 'Конструктори' : 'Constructors')}</h3>{list.length ? <><table className={kit.rows}><thead><tr><th scope="col">{uk ? '№' : 'Pos'}</th><th scope="col" data-l>{kind === 'drivers' ? t('driver') : t('constructor')}</th><th scope="col" data-l><span hidden>{t('points')}</span></th><th scope="col">{t('points')}</th></tr></thead>
      <tbody>{list.map(r => <tr key={`${r.position_display_order}:${r.entity_id}`} data-win={r.championship_won && !provisional || undefined}><td>{r.position_text}</td><td data-l>{r.entity_id ? <Link href={`/${kind}/${r.entity_id}`}>{kind === 'drivers' ? name(r) : teamName(r)}</Link> : r.entity_name ?? '—'}{kind === 'constructors' && r.engine_manufacturer_external_id && <small>{uk ? 'двигун' : 'engine'}: {r.engine_manufacturer_external_id}</small>}</td>
        <td data-l className={styles.meter}><i style={{ '--d': Number(r.championship_points) / top } as CSSProperties} /></td><td>{decimal(r.championship_points, locale)}</td></tr>)}</tbody></table><p className={kit.caption}>F1DB, {list[0].release_tag}</p></> : <p>{uk ? 'Даних класифікації немає.' : 'No classification records.'}</p>}</div>; };
  return <div className={kit.page} data-testid="season-dossier">
    <header className={styles.cover} data-testid="editorial-hero"><div data-testid="season-cover">
      <h1><span>{title.replace(year, '')}</span>{year}</h1>
      <p className={styles.lead}>{first?.entity_id ? <>{provisional ? (uk ? 'Чемпіонат триває. Лідирує ' : 'The championship is still running. The leader is ') : (uk ? 'Чемпіон світу – ' : 'World champion: ')}<Link href={`/drivers/${first.entity_id}`}>{name(first)}</Link>{provisional ? '.' : `, ${plural(Number(first.championship_points), locale, ['очко', 'очки', 'очок'], ['point', 'points'])}.`}</> : (uk ? 'Заліку чемпіонату для цього сезону немає.' : 'Championship standings are unavailable for this season.')}
        {cup?.entity_id && !provisional && <> {uk ? 'Кубок конструкторів – ' : 'Constructors’ title: '}<Link href={`/constructors/${cup.entity_id}`}>{teamName(cup)}</Link>.</>}</p>
      <Stats testId="statistic-strip" items={[{ value: races.length, label: plural(races.length, locale, ['гонка', 'гонки', 'гонок'], ['race', 'races']).replace(/^\S+\s/, '') }, ...(winners.size ? [{ value: winners.size, label: plural(winners.size, locale, ['переможець', 'переможці', 'переможців'], ['winner', 'winners']).replace(/^\S+\s/, '') }] : []),
        { value: new Set(lineups.map(l => l.driver_id)).size, label: uk ? 'пілотів' : 'drivers' }, { value: field.length, label: uk ? 'команд' : 'teams' }]} />
      <p className={kit.caption}>{uk ? 'Очки чемпіонату' : 'Championship points'}: F1DB</p></div>
      {cover ? <Photo asset={cover} label={title} locale={locale} cover /> : drawn.length > 0 && <figure className={styles.mosaic}><div>{drawn.map(r => <Outline key={r.id} layout={r.external_layout_id} width={14} />)}</div><figcaption className={kit.caption}>{uk ? 'Траси сезону. ' : 'Circuits of the season. '}<OutlineCredit layouts={drawn.map(r => r.external_layout_id)} locale={locale} /></figcaption></figure>}</header>
    {provisional && <p className={styles.provisional} role="note">{uk ? 'Цей сезон у випуску F1DB ще не завершено. Залік попередній; календар може містити гонки без результатів.' : 'This season is incomplete in the F1DB release. Standings are provisional; the calendar may include races without results.'}{history?.dataset_release === 'v2026.23.0' && (uk ? ' Історію сезону написано за повнішим випуском F1DB v2026.23.0, тому вона описує й гонки, яких тут ще немає.' : ' The season story was written from the fuller F1DB v2026.23.0 release, so it also describes races that are not listed here yet.')}</p>}
    <SectionNav label={uk ? 'Розділи сезону' : 'Parts of the season'} items={[...(fight.length > 1 ? [{ id: 'season-fight', label: uk ? 'Боротьба' : 'Title fight' }] : []), { id: 'season-calendar', label: uk ? 'Гонки' : 'Races' }, ...(history ? [{ id: 'season-history', label: uk ? 'Історія' : 'Story' }] : []), { id: 'season-classifications', label: uk ? 'Залік' : 'Standings' }, { id: 'season-field', label: uk ? 'Склади' : 'Line-ups' }]} />
    {fight.length > 1 && run.length > 1 && <Section id="season-fight" title={uk ? 'Боротьба, гонка за гонкою' : 'The fight, race by race'} note={uk ? 'Очки, здобуті в гонках. Пересувайте графік.' : 'Points scored in the races. Drag across the chart.'}>
      <TitleFight locale={locale} start={run.length - 1} drivers={fight} rounds={run.map(r => ({ round: r.round, name: prix(r), code: shortCode(prix(r)), winner: won(r), path: outlinePath(r.external_layout_id) }))} />
      {differs && <p className={kit.caption} role="note">{uk ? 'Сума очок за гонки відрізняється від підсумкового заліку: за правилами того сезону враховували не всі результати або окремо давали очки за спринти. Місця в чемпіонаті визначає залік нижче.' : 'These race points differ from the final standings: the rules of that season dropped some results or gave separate points for sprints. The standings below decide the championship.'}</p>}
    </Section>}
    <Section id="season-calendar" testId="season-calendar" title={uk ? `${plural(races.length, locale, ['гонка', 'гонки', 'гонок'], ['race', 'races'])} сезону` : `The ${plural(races.length, locale, ['', '', ''], ['race', 'races'])} of the season`}>
      {races.length ? <ol className={styles.calendar}>{races.map(r => <li key={r.id}><Link href={`/races/${r.id}`} tabIndex={-1} aria-hidden="true"><Outline layout={r.external_layout_id} width={16} /></Link><h3><Link href={`/races/${r.id}`}>{r.round}. {prix(r)}</Link></h3>
        <p>{won(r)}</p><p>{r.circuit_id && <Link href={`/circuits/${r.circuit_id}`}>{place(r)}</Link>}{r.race_date && <><br />{longDate(r.race_date, locale)?.replace(` ${year}`, '')}</>}</p></li>)}</ol> : <p>{t('noRaces')}</p>}
    </Section>
    {history && <Section id="season-history" testId="season-history" title={uk ? `Яким був ${year} рік` : `What ${year} was about`}>
      <TabReader id="season-story" label={uk ? 'Розділи історії' : 'Story chapters'} items={history.sections.map((s, i) => { const photo = photos[i]; return { key: s.id, mark: i + 1, name: s.title[locale], panel: <article id={s.id} data-testid="season-history-section" className={styles.panel} data-one={!photo || undefined}><div><h3>{s.title[locale]}</h3>{linked(s.body[locale], s.links[locale], address)}
        <p className={styles.cite}>{uk ? 'Джерела' : 'Sources'}: {s.sources.map((x, k) => <span key={x.url}>{k > 0 && ', '}<a href={x.url} rel="noreferrer">{x.publisher}</a></span>)}{s.rounds?.map(n => races.find(r => r.round === n)).filter(r => r !== undefined).map(r => <span key={r.id}>. <Link href={`/races/${r.id}`}>{prix(r)}</Link></span>)}</p></div>{photo && <Photo asset={photo} label={title} locale={locale} />}</article> }; })} />
      <Note label={`${uk ? 'Джерела тексту' : 'Sources of the text'}: ${references.length}`}><ol>{references.map(s => <li key={s.url}><a href={s.url} rel="noreferrer">{s.title}</a>, {s.publisher}. {uk ? 'Переглянуто' : 'Accessed'} <time dateTime={s.accessed_on}>{s.accessed_on}</time></li>)}</ol>
        <p>{uk ? `Текст написано й перевірено за джерелами за участю ШІ; результати звірено з F1DB ${history.dataset_release}.` : `Written and checked against its sources with AI assistance; results compared with F1DB ${history.dataset_release}.`}</p></Note>
    </Section>}
    <SeasonStories year={y} locale={locale} />
    {run.length > 0 && drivers.length > 0 && <Section id="season-results" title={uk ? 'Усі результати' : 'Every result'}><div className={kit.scroll} role="region" tabIndex={0} aria-label={uk ? 'Результати за етапами' : 'Results by round'}>{matrix(drivers.slice(0, 10))}</div>
      <p className={kit.caption}>{uk ? '× без класифікованого фінішу; порожньо, якщо пілот не стартував' : '× no classified finish; empty when the driver did not start'}</p>
      {drivers.length > 10 && <Note label={uk ? `Ще ${plural(drivers.length - 10, locale, ['пілот', 'пілоти', 'пілотів'], ['', ''])}` : `${drivers.length - 10} more drivers`}><div className={kit.scroll} role="region" tabIndex={0} aria-label={uk ? 'Решта результатів' : 'Other results'}>{matrix(drivers.slice(10))}</div></Note>}</Section>}
    <Section id="season-classifications" title={provisional ? (uk ? 'Попередній залік' : 'Provisional standings') : (uk ? 'Підсумковий залік' : 'Final standings')}><div className={styles.two}>{standing(drivers, 'drivers')}{standing(teams, 'constructors')}</div></Section>
    <Section id="season-field" title={t('lineups')} note={t('lineupsLead')}>{field.length ? <ol className={styles.teams}>{field.map(([key, list]) => <li key={key}><h3><Link href={`/constructors/${key}`}>{list[0].constructor_name}</Link></h3>
      <ul>{list.map(d => <li key={d.driver_id}><Link href={`/drivers/${d.driver_id}`}>{personName({ name: d.driver_name, common_name: rows.get(d.driver_id)?.[0].driver_common_name }, locale)}</Link> <span>{t('raceWins', { races: d.races, wins: d.wins })}</span></li>)}</ul></li>)}</ol> : <p>{t('noLineups')}</p>}
      <p>{[earlier, later].flatMap(n => n ? [<span key={n} style={{ marginRight: 36 }}><Go href={`/seasons/${n}`}>{t('seasonTitle', { year: String(n) })}</Go></span>] : [])}</p>
      <Note label={uk ? 'Про ці дані' : 'About these data'}><p>{uk ? 'Очки заліку наведено за джерелом, а не обчислено як суму гонок. Склади складено за результатами гонок, а не за контрактами.' : 'Championship points are taken from the source, not summed from races. Line-ups come from race results, not contracts.'}</p><p><Link href="/sources">{t('sourceLink')}</Link></p></Note></Section>
  </div>;
}
