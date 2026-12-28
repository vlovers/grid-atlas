import { getLocale, getTranslations } from 'next-intl/server';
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
  return <section className="page" data-testid="global-search">
    <h1>{locale === 'uk' ? 'Пошук в архіві' : 'Search the archive'}</h1>
    <form action={`/${locale}/search`} role="search">
      <label htmlFor="archive-query">{locale === 'uk' ? 'Ім’я, назва або рік' : 'Name, title or year'}</label>{' '}
      <input id="archive-query" name="q" defaultValue={q} maxLength={100} type="search" />{' '}
      <button type="submit">{t('search')}</button>
    </form>
    {q && !matches.length && <p>{t('noMatches')}</p>}
    <ul>{matches.filter(row => kinds.has(row.kind) && /^[1-9][0-9]*$/.test(row.id)).map(row => <li key={`${row.kind}:${row.id}`}>
      <a href={`/${locale}/${row.kind}/${row.id}`}>{row.name}</a> · {labels[row.kind]}
    </li>)}</ul>
    <nav aria-label={locale === 'uk' ? 'Сторінки результатів пошуку' : 'Search result pages'}>
      {page > 1 && <a href={pageHref(`/${locale}/search`, page - 1, q)}>{locale === 'uk' ? 'Назад' : 'Previous'}</a>}{' '}
      {matches.length === 50 && page < 1001 && <a href={pageHref(`/${locale}/search`, page + 1, q)}>{locale === 'uk' ? 'Далі' : 'Next'}</a>}
    </nav>
  </section>;
}
