import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Link } from '@/i18n/navigation';
import { raceStory } from '@/components/editorial/race-story-data';
import type { ChampionshipRow } from '@/components/championship-table';
import { Go, Note, Photo, Section, Stats, kit, photosOf } from '@/components/kit';
import { Outline, OutlineCredit, outlinePath } from '@/components/kit/outline';
import { MediaCollection } from '@/components/media/collection';
import publication from '@/components/media/publication.json';
import type { MediaAsset } from '@/components/media/registry';
import { RaceStory } from '@/components/race/story';
import { WhatIf } from '@/components/race/what-if';
import styles from '@/components/race/race.module.css';
import { circuitName, countryName, decimal, longDate, personName, unit, raceTitle, retirementReason } from '@/content/names';
import { getData, getOptionalArchiveData, type DriverEntry, type Race, type RaceProfile, type Result } from '@/lib/api';
import { validId } from '@/lib/catalogue';
import { finalRacePoints, titleRace } from '@/lib/title-race';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations('UI'), locale = await getLocale() as 'uk' | 'en', { id } = await params;
  if (!validId(id)) return { title: t('raceMissing') };
  const [race] = await getData<RaceProfile>(`/api/races/${id}`);
  return { title: race ? raceTitle(race, locale) : t('raceMissing') };
}

/** What the last race decided: only when the scoring of that season allows an exact calculation. */
async function whatIf(race: RaceProfile, rounds: Race[], locale: 'uk' | 'en') {
  if (!finalRacePoints(race.season_year) || !rounds.length || race.round !== Math.max(...rounds.map(r => r.round))) return null;
  const table = await getOptionalArchiveData<ChampionshipRow>(`/api/seasons/${race.season_year}/standings/drivers`);
  const top = (table.value ?? []).filter(row => row.entity_id && row.entity_name).slice(0, 5);
  if (!top[0]?.championship_won || top[0].classification_status !== 'source_reported_final') return null;
  const careers = await Promise.all(top.map(row => getOptionalArchiveData<DriverEntry>(`/api/drivers/${row.entity_id}/entries`)));
  const known = await Promise.all(top.map(row => getOptionalArchiveData<{ fields: { common_name?: string } }>(`/api/drivers/${row.entity_id}/identity`)));
  if (careers.some(career => career.status !== 'available')) return null;
  const scored = await getData<Result>(`/api/races/${race.id}/results?limit=100`);
  return titleRace(race.season_year, top.map((row, i) => ({ id: row.entity_id!, name: personName({ name: row.entity_name!, common_name: known[i].value?.[0]?.fields.common_name }, locale), total: Number(row.championship_points) })),
    new Map(top.map((row, i) => [row.entity_id!, (careers[i].value ?? []).filter(e => e.season_year === race.season_year).map(e => ({ final: e.race_id === race.id, position: e.position_number,
      points: e.race_id === race.id ? Number(scored.find(r => r.driver_id === row.entity_id)?.points ?? 0) : null }))])));
}

export default async function RacePage({ params }: Props) {
  const locale = await getLocale() as 'uk' | 'en', uk = locale === 'uk', t = await getTranslations('UI'), { id } = await params;
  if (!validId(id)) notFound();
  const [[race], results] = await Promise.all([getData<RaceProfile>(`/api/races/${id}`), getData<Result>(`/api/races/${id}/results?limit=100`)]);
  if (!race) notFound();
  const [told, calendar] = await Promise.all([raceStory(race.season_year, race.round), getOptionalArchiveData<Race>(`/api/seasons/${race.season_year}/races?limit=100`)]);
  const rounds = calendar.value ?? [], title = raceTitle(race, locale), season = t('seasonTitle', { year: race.season_year }), decider = await whatIf(race, rounds, locale);
  const place = race.circuit_id && race.circuit_name ? circuitName({ external_id: race.circuit_external_id, common_name: race.circuit_common_name, name: race.circuit_name }, locale) : null;
  const driver = (r: Result) => personName({ name: r.driver, common_name: r.driver_common_name }, locale), team = (r: Result) => r.constructor_common_name ?? r.constructor;
  const winners = results.filter(r => r.position_number === 1), pole = results.filter(r => r.pole_position), fastest = results.filter(r => r.fastest_lap);
  const people = (rows: Result[]) => rows.map((r, i) => <span key={r.position_display_order}>{i > 0 && ', '}<Link href={`/drivers/${r.driver_id}`}>{driver(r)}</Link></span>);
  const address = new Map([...results.flatMap(row => [[`driver:${row.driver}`, `/drivers/${row.driver_id}`], [`constructor:${row.constructor}`, `/constructors/${row.constructor_id}`]] as const),
    ...[race, ...rounds].flatMap(row => row.circuit_id && row.circuit_name ? [[`circuit:${row.circuit_name}`, `/circuits/${row.circuit_id}`] as const] : [])]);
  const [cover, ...others] = photosOf({ type: 'race', id: race.external_id }), photos = others.slice(0, told ? 3 : 0), used = new Set([cover, ...photos].flatMap(a => a ? [a.id] : [])), rest = others.filter(a => !used.has(a.id) && a.subject.type === 'race'), drawn = outlinePath(race.external_layout_id);
  const near = [race.round - 1, race.round + 1].flatMap(n => rounds.filter(r => r.round === n)), most = Math.max(1, ...results.map(r => r.laps ?? 0));
  const teams = [...Map.groupBy(results, r => r.constructor_id)].sort((a, b) => a[1][0].position_display_order - b[1][0].position_display_order);
  const facts = [
    ...(winners.length ? [{ value: '1', label: <><b>{people(winners)}</b><br />{winners.map(team).filter((x, i, all) => all.indexOf(x) === i).join(', ')}</> }] : []),
    ...(race.laps ? [{ value: race.laps, label: race.course_length_km ? `${unit(race.laps, locale, ['коло', 'кола', 'кіл'], ['lap', 'laps'])} ${uk ? 'по' : 'of'} ${decimal(race.course_length_km, locale)} ${uk ? 'км' : 'km'}` : t('laps') }] : []),
    { value: results.filter(r => r.position_number).length || results.length, label: results.some(r => r.position_number) ? (uk ? `класифіковано з ${results.length}` : `classified of ${results.length}`) : (uk ? 'записів у протоколі' : 'entries recorded') },
  ];
  const more = <div className={styles.nearby}><h3>{uk ? 'Поруч в архіві' : 'Nearby in the archive'}</h3><ul>
    <li><Link href={`/seasons/${race.season_year}`}>{season}</Link></li>{place && <li><Link href={`/circuits/${race.circuit_id}?race=${race.id}`}>{place}</Link></li>}
    {near.map(r => <li key={r.id}><Link href={`/races/${r.id}`}>{raceTitle({ ...r, season_year: race.season_year }, locale)}</Link></li>)}</ul></div>;
  return <div className={kit.page} data-testid="race-dossier">
    <header className={styles.cover} data-plain={!cover && !drawn || undefined} data-testid="editorial-hero"><div>
      <p className={kit.kick}><Link href={`/seasons/${race.season_year}`}>{season}</Link>, {t('round', { round: race.round }).toLowerCase()}{rounds.length ? ` ${uk ? 'із' : 'of'} ${rounds.length}` : ''}</p>
      <h1 className={kit.h1}>{title}</h1>
      <p className={kit.lead}>{longDate(race.race_date, locale) ?? t('unknownDate')}. {place ? <><Link className={kit.link} href={`/circuits/${race.circuit_id}`}>{place}</Link>{race.country && place !== countryName(race.country, locale) ? `, ${countryName(race.country, locale)}` : ''}</> : t('unknownCircuit')}{title !== race.official_name && <><br /><span className={kit.quiet} lang="und">{race.official_name}</span></>}</p>
      <Stats items={facts} testId="statistic-strip" />
    </div>{cover ? <Photo asset={cover} label={title} locale={locale} cover /> : drawn && <figure><Outline layout={race.external_layout_id} label={uk ? `Контур траси: ${place}` : `Circuit outline: ${place}`} className={styles.outline} /><figcaption className={kit.caption}><OutlineCredit layouts={[race.external_layout_id]} locale={locale} /></figcaption></figure>}</header>
    {told && <RaceStory story={told.story} locale={locale} address={address} photos={photos} label={title} aside={<>{decider && <WhatIf race={decider} locale={locale} />}{more}</>} />}
    <Section id="race-classification" title={uk ? 'Класифікація' : 'Classification'} testId="race-classification-visual"
      note={(pole.length > 0 || fastest.length > 0) && <>{pole.length > 0 && <>{uk ? 'Поул' : 'Pole'}: {people(pole)}</>}{pole.length > 0 && fastest.length > 0 && '. '}{fastest.length > 0 && <>{uk ? 'Найшвидше коло' : 'Fastest lap'}: {people(fastest)}</>}</>}>
      {results.length ? <table className={kit.rows}><thead><tr><th scope="col">{uk ? '№' : 'Pos'}</th><th scope="col" data-l>{t('driver')}</th><th scope="col" data-l data-wide>{t('constructor')}</th><th scope="col" data-l>{t('laps')}</th><th scope="col">{t('points')}</th></tr></thead>
        <tbody>{results.map(r => <tr key={r.position_display_order} data-win={r.position_number === 1 || undefined} data-out={r.position_number ? undefined : true}>
          <td>{r.position_text}</td><td data-l><Link href={`/drivers/${r.driver_id}`}>{driver(r)}</Link>{r.shared_car && <small>{t('sharedCar')}</small>}</td>
          <td data-l data-wide><Link href={`/constructors/${r.constructor_id}`}>{team(r)}</Link></td>
          <td data-l className={styles.bar}><i style={{ '--d': (r.laps ?? 0) / most } as CSSProperties}>{r.laps ?? '—'}{r.reason_retired && <span>{retirementReason(r.reason_retired, locale)}</span>}</i></td>
          <td>{r.points === null ? '—' : decimal(r.points, locale)}</td></tr>)}</tbody></table> : <p>{t('noResults')}</p>}
    </Section>
    {teams.length > 0 && <Section id="race-connections" title={uk ? 'Команди в гонці' : 'Teams in the race'} testId="race-constructor-field">
      <ol className={styles.teams}>{teams.map(([key, rows]) => <li key={key}><h3><Link href={`/constructors/${key}`}>{team(rows[0])}</Link></h3>
        <ul>{rows.map(r => <li key={r.position_display_order}><span>{r.position_text}</span><Link href={`/drivers/${r.driver_id}`}>{driver(r)}</Link></li>)}</ul></li>)}</ol>
    </Section>}
    {rest.length > 0 && <MediaCollection exclude={used} assets={publication.assets as MediaAsset[]} subject={{ type: 'race', id: race.external_id }} label={title} locale={locale} />}
    <Section id="race-context" title={uk ? 'Куди далі' : 'Where next'} testId="race-visual-journey">
      <ul className={styles.near}><li><Link href={`/seasons/${race.season_year}`}><span>{uk ? 'Увесь сезон' : 'The whole season'}</span>{season}</Link></li>
        {place && <li><Link href={`/circuits/${race.circuit_id}`}><span>{uk ? 'Історія траси' : 'History of the circuit'}</span>{place}</Link></li>}
        {near.map(r => <li key={r.id}><Link href={`/races/${r.id}`}><span>{r.round < race.round ? (uk ? 'Попередня гонка' : 'Previous race') : (uk ? 'Наступна гонка' : 'Next race')}</span>{raceTitle({ ...r, season_year: race.season_year }, locale)}</Link></li>)}</ul>
      <Note label={uk ? 'Про ці дані' : 'About these data'}><p>{uk ? 'Результати, поул, найшвидше коло й дані траси походять з архіву F1DB. Спільні автомобілі дають кілька рядків для одного місця; «—» означає, що джерело не має значення.' : 'Results, pole, fastest lap and circuit data come from the F1DB archive. Shared cars give several rows for one place; “—” means the source has no value.'}</p><p><Link href="/sources">{t('sourceLink')}</Link></p></Note>
      <Go href={`/seasons/${race.season_year}`}>{season}</Go>
    </Section>
  </div>;
}
