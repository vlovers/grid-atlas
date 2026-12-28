import { getLocale, getTranslations } from 'next-intl/server';
import styles from '@/components/atlas/catalogue.module.css';
import { kit } from '@/components/kit';
import tools from '@/components/kit/tools.module.css';
import { knownName } from '@/content/known-name';
import { circuitName, type Locale } from '@/content/names';
import { getData } from '@/lib/api';
import { catalogueParams, pageHref, type CatalogueParams } from '@/lib/catalogue';
import { routeMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const generateMetadata = async () => {
  const locale = await getLocale();
  const t = await getTranslations('UI');
  return { ...routeMetadata(locale, '/search', true), title: t('search') };
};
type Match = { id: string; name: string; external_id: string; kind: 'drivers' | 'constructors' | 'circuits' | 'entrants' | 'races' | 'seasons' };
const kinds = new Set(['drivers', 'constructors', 'circuits', 'entrants', 'races', 'seasons']);
export default async function Search({ searchParams }: { searchParams: Promise<CatalogueParams> }) {
  const locale = await getLocale();
  const t = await getTranslations('UI');
  const { q, page } = catalogueParams(await searchParams);
  const matches = q ? await getData<Match>(`/api/search?${new URLSearchParams({ q, limit: '50', offset: String((page - 1) * 50) })}`) : [];
  const labels = locale === 'uk'
    ? { drivers: 'Пілоти', constructors: 'Конструктори', circuits: 'Траси', entrants: 'Учасники', races: 'Гонки', seasons: 'Сезони' }
    : { drivers: 'Drivers', constructors: 'Constructors', circuits: 'Circuits', entrants: 'Entrants', races: 'Races', seasons: 'Seasons' };
  const found = matches.filter(row => kinds.has(row.kind) && /^[1-9][0-9]*$/.test(row.id)), groups = [...Map.groupBy(found, row => row.kind)];
  return <section className={kit.page} data-testid="global-search">
    <header className={styles.top}><h1 className={kit.h1}>{locale === 'uk' ? 'Пошук в архіві' : 'Search the archive'}</h1></header>
    <form action={`/${locale}/search`} role="search" className={styles.search} style={{ marginTop: 22 }}>
      <label htmlFor="archive-query">{locale === 'uk' ? 'Ім’я, назва або рік' : 'Name, title or year'}</label>
      <div><input id="archive-query" name="q" defaultValue={q} maxLength={100} type="search" /><button type="submit">{t('search')}</button></div>
    </form>
    {!q && <nav className={tools.links} aria-label={locale === 'uk' ? 'Розділи архіву' : 'Parts of the archive'}>{(['seasons', 'races', 'drivers', 'constructors', 'circuits'] as const).map(kind => <a key={kind} href={`/${locale}/${kind}`}>{labels[kind]}</a>)}</nav>}
    {q && !matches.length && <p role="status" className={styles.empty}>{t('noMatches')}</p>}
    <div className={styles.found}>{groups.map(([kind, rows]) => <section key={kind} aria-labelledby={`found-${kind}`}><h2 id={`found-${kind}`}>{labels[kind]}</h2><ul>{rows.map(row => <li key={row.id}><a href={`/${locale}/${row.kind}/${row.id}`}>{row.kind === 'drivers' ? knownName('driver', row.name, locale as Locale) : row.kind === 'constructors' ? knownName('constructor', row.name, locale as Locale) : row.kind === 'circuits' ? circuitName({ external_id: row.external_id, common_name: null, name: row.name }, locale as Locale) : row.name}</a></li>)}</ul></section>)}</div>
    <nav className={styles.pages} aria-label={locale === 'uk' ? 'Сторінки результатів пошуку' : 'Search result pages'}>
      {page > 1 && <a className={kit.go} href={pageHref(`/${locale}/search`, page - 1, q)}>{locale === 'uk' ? 'Назад' : 'Previous'}</a>}
      {matches.length === 50 && page < 1001 && <a className={kit.go} href={pageHref(`/${locale}/search`, page + 1, q)}>{locale === 'uk' ? 'Далі' : 'Next'}</a>}
    </nav>
  </section>;
}
