import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { scaleSeasons } from '@/components/home/scale-data';
import { SeasonScale } from '@/components/home/season-scale';
import { Section, kit } from '@/components/kit';
import { OutlineCredit } from '@/components/kit/outline';
import styles from '@/components/atlas/catalogue.module.css';
import { personName } from '@/content/names';
import { localizedMetadata } from '@/i18n/metadata';
import { getData, type CatalogueEntity, type SeasonSummary } from '@/lib/api';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => localizedMetadata('seasonsTitle');
export default async function Seasons() {
  const t = await getTranslations('UI'), locale = await getLocale() as 'uk' | 'en', uk = locale === 'uk';
  const [summary, circuits] = await Promise.all([getData<SeasonSummary>('/api/seasons/summary'), getData<CatalogueEntity>('/api/circuits?limit=100')]), scale = scaleSeasons(summary, circuits, locale);
  const decades = [...Map.groupBy([...summary].sort((a, b) => a.year - b.year), s => Math.floor(s.year / 10) * 10)];
  return <div className={kit.page} data-testid="season-index">
    <header className={styles.top} data-testid="editorial-hero"><h1 className={kit.h1}>{t('seasonsTitle')}</h1><p className={kit.lead}>{t('seasonsLead')}</p></header>
    {scale.length ? <><SeasonScale seasons={scale} initial={scale.at(-1)!.year} locale={locale} open={uk ? 'Відкрити сезон' : 'Open the season'} /><p className={kit.caption}><OutlineCredit layouts={scale.flatMap(s => s.layouts)} locale={locale} /></p>
      <Section id="all-seasons" title={uk ? 'Чемпіони за роками' : 'Champions by year'} note={uk ? 'Чемпіон і кількість гонок' : 'Champion and number of races'}>
        <nav className={kit.chips} aria-label={uk ? 'Десятиліття' : 'Decades'}>{decades.map(([decade]) => <a key={decade} href={`#decade-${decade}`}>{uk ? `${decade}-ті` : `${decade}s`}</a>)}</nav>
        <div className={styles.decades}>{decades.map(([decade, list]) => <section key={decade} id={`decade-${decade}`} aria-labelledby={`decade-title-${decade}`}><h3 id={`decade-title-${decade}`}>{uk ? `${decade}-ті` : `${decade}s`}</h3><ul>{list.map(s => <li key={s.year}><Link href={`/seasons/${s.year}`} prefetch={false}><b>{s.year}</b><span>{s.champion ? personName({ name: s.champion, common_name: s.champion_common_name }, locale) : '–'}</span><small>{s.races}</small></Link></li>)}</ul></section>)}</div></Section></> : <p>{t('noSeasons')}</p>}
  </div>;
}
