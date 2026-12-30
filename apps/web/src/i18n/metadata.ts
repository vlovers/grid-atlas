import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { catalogueParams, pageHref, type CatalogueParams } from '@/lib/catalogue';
import { routeMetadata, withSocial } from '@/lib/seo';
import { getData } from '@/lib/api';

const pages = {
  driversTitle: ['/drivers', 'driversLead'], constructorsTitle: ['/constructors', 'constructorsLead'],
  circuitsTitle: ['/circuits', 'circuitsLead'], seasonsTitle: ['/seasons', 'seasonsLead'],
  grandsPrix: ['/races', 'racesLead'],
  lineageTitle: ['/lineage', 'lineageLead'], sourcesTitle: ['/sources', 'sourcesLead'],
} as const;

export async function localizedMetadata(title: keyof typeof pages, searchParams?: Promise<CatalogueParams>): Promise<Metadata> {
  const t = await getTranslations('UI');
  const locale = await getLocale();
  const { page, offset, size, q, filters, view } = catalogueParams(await searchParams ?? {}, title === 'driversTitle' || title === 'constructorsTitle');
  const [path, description] = pages[title];
  const suffix = page > 1 ? ` · ${locale === 'uk' ? 'Сторінка' : 'Page'} ${page}` : '';
  const emptyPage = page > 1 && !q && !(await getData(`/api${path}?${new URLSearchParams({ limit: String(size), offset: String(offset), q })}`)).length;
  const href = pageHref(path, page);
  return withSocial(locale, href, { ...routeMetadata(locale, href, Boolean(q) || Object.keys(filters).length > 0 || Boolean(view) || emptyPage), title: `${t(title)}${suffix}`, description: `${t(description)}${suffix}` });
}
