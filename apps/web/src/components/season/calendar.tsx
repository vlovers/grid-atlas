import { Link } from '@/i18n/navigation';
import { Outline, outlinePath } from '@/components/kit/outline';
import { circuitIdOfLayout, circuitName, grandPrix, longDate, personName, type Locale } from '@/content/names';
import type { Race } from '@/lib/api';
import styles from './season.module.css';

export const shortPrix = (race: Race, year: number, locale: Locale) => grandPrix({ ...race, season_year: year }, locale).replace(/^Гран-прі (?=\S)/, locale === 'uk' ? 'ГП ' : '').replace(/ Grand Prix$/, ' GP');
export const placeOf = (race: Race, locale: Locale) => circuitName({ external_id: circuitIdOfLayout(race.external_layout_id), common_name: race.circuit_common_name, name: race.circuit_name ?? '' }, locale);
export const winnersOf = (race: Race, locale: Locale) => race.winners.map(w => personName({ name: w.driver, common_name: w.driver_common_name }, locale)).join(' / ');

/** The rounds of one season with the layout they were driven on. */
export function SeasonCalendar({ races, year, locale }: { races: readonly Race[]; year: number; locale: Locale }) {
  return <ol className={styles.calendar}>{races.map(r => <li key={r.id}>{outlinePath(r.external_layout_id) && <Link href={`/races/${r.id}`} tabIndex={-1} aria-hidden="true"><Outline layout={r.external_layout_id} width={16} /></Link>}<h3><Link href={`/races/${r.id}`}>{r.round}. {shortPrix(r, year, locale)}</Link></h3>
    <p>{winnersOf(r, locale)}</p><p>{r.circuit_id && <Link href={`/circuits/${r.circuit_id}`}>{placeOf(r, locale)}</Link>}{r.race_date && <><br />{longDate(r.race_date, locale)?.replace(` ${year}`, '')}</>}</p></li>)}</ol>;
}
