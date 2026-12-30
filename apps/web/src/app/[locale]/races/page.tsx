import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { EditorialSelect } from '@/components/editorial/select';
import { Go, Section, kit } from '@/components/kit';
import { OutlineCredit } from '@/components/kit/outline';
import { SeasonCalendar } from '@/components/season/calendar';
import team from '@/components/team/team.module.css';
import styles from '@/components/atlas/catalogue.module.css';
import { localizedMetadata } from '@/i18n/metadata';
import { getData, type Race, type SeasonSummary } from '@/lib/api';
import { number, personName, plural } from '@/content/names';

export const dynamic = 'force-dynamic';
type Props = { searchParams: Promise<{ year?: string | string[] }> };
export const generateMetadata = async ({ searchParams }: Props) => {
  const metadata = await localizedMetadata('grandsPrix');
  // every season has its own indexed page; the chosen calendar here is only a view of it
  return (await searchParams).year === undefined ? metadata : { ...metadata, robots: { index: false, follow: true } };
};

export default async function Races({ searchParams }: Props) {
  const t = await getTranslations('UI'), locale = await getLocale() as 'uk' | 'en', uk = locale === 'uk', { year } = await searchParams;
  const summary = (await getData<SeasonSummary>('/api/seasons/summary')).sort((a, b) => b.year - a.year), asked = typeof year === 'string' && /^\d{4}$/.test(year) ? Number(year) : null;
  const season = summary.find(s => s.year === asked) ?? summary[0], races = season ? (await getData<Race>(`/api/seasons/${season.year}/races?limit=100`)).sort((a, b) => a.round - b.round) : [], total = summary.reduce((n, s) => n + s.races, 0);
  const decades = [...Map.groupBy([...summary].reverse(), s => Math.floor(s.year / 10) * 10)];
  return <div className={kit.page} data-testid="race-index">
    <header className={styles.top} data-testid="editorial-hero"><h1 className={kit.h1}>{t('grandsPrix')}</h1><p className={kit.lead}>{total > 0 && (uk ? `${number(total, locale)} Гран-прі, ${plural(summary.length, locale, ['сезон', 'сезони', 'сезонів'], ['', ''])}. ` : `${plural(total, locale, ['', '', ''], ['Grand Prix', 'Grands Prix'])} in ${plural(summary.length, locale, ['', '', ''], ['season', 'seasons'])}. `)}{t('racesLead')}</p></header>
    {season ? <><Section id="race-calendar" testId="race-calendar" title={uk ? `Сезон ${season.year}` : `The ${season.year} season`} more={<Go href={`/seasons/${season.year}`}>{uk ? 'Уся історія сезону' : 'The whole season'}</Go>}>
      <form method="get" action={`/${locale}/races#race-calendar`} className={team.picker}><label htmlFor="race-year">{t('season')}</label><EditorialSelect id="race-year" name="year" defaultValue={season.year}>{summary.map(s => <option key={s.year} value={s.year}>{s.year}</option>)}</EditorialSelect><button type="submit">{uk ? 'Показати гонки' : 'Show the races'}</button></form>
      {races.length ? <SeasonCalendar races={races} year={season.year} locale={locale} /> : <p>{t('noRaces')}</p>}<p className={kit.caption}><OutlineCredit layouts={races.map(r => r.external_layout_id)} locale={locale} /></p></Section>
      <Section id="race-years" title={uk ? 'Усі сезони' : 'Every season'} note={uk ? 'Чемпіон і кількість гонок' : 'Champion and number of races'}><div className={styles.decades}>{decades.map(([decade, list]) => <section key={decade} aria-labelledby={`races-${decade}`}><h3 id={`races-${decade}`}>{uk ? `${decade}-ті` : `${decade}s`}</h3><ul>{list.map(s => <li key={s.year}><Link href={`/races?year=${s.year}#race-calendar`} prefetch={false}><b>{s.year}</b><span>{s.champion ? personName({ name: s.champion, common_name: s.champion_common_name }, locale) : '–'}</span><small>{s.races}</small></Link></li>)}</ul></section>)}</div></Section></> : <p>{t('noSeasons')}</p>}
  </div>;
}
