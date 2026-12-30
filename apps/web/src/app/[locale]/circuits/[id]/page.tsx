import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { CircuitProductionPage } from '@/components/editorial/circuit-production-page';
import { circuitReaderDescription, isCircuitReaderBatch } from '@/components/editorial/circuit-reader-cohort';
import { getData } from '@/lib/api';
import { catalogueParams, pageHref, validId, type CatalogueParams } from '@/lib/catalogue';
import { entitySeo } from '@/lib/entity-seo';
import { routeMetadata, withSocial } from '@/lib/seo';

export const dynamic = 'force-dynamic';
const CIRCUIT_PAGE_SIZE = 25;
type Circuit = { id: string; name: string; external_id: string; races: number; first_season: number | null; last_season: number | null };
type Props = { params: Promise<{ id: string; locale: string }>; searchParams: Promise<CatalogueParams> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const t = await getTranslations('UI');
  const { id, locale } = await params;
  if (!validId(id)) return { title: t('circuitMissing') };
  const [{ title, description }, [circuit]] = await Promise.all([
    entitySeo('circuits', id, locale), getData<Circuit>(`/api/circuits/${id}`),
  ]);
  const { page, q } = catalogueParams(await searchParams);
  const offset = (page - 1) * CIRCUIT_PAGE_SIZE;
  const suffix = page > 1 ? ` · ${locale === 'uk' ? 'Сторінка' : 'Page'} ${page}` : '';
  const href = pageHref(`/circuits/${id}`, page);
  return withSocial(locale, href, { ...routeMetadata(locale, href, Boolean(q) || (page > 1 && offset >= circuit.races)),
    title: `${title}${suffix}`, description: `${isCircuitReaderBatch(circuit.external_id) ? circuitReaderDescription(circuit.name, locale) : description}${suffix}`,
  });
}

export default async function CircuitPage({ params, searchParams }: Props) {
  const { id, locale } = await params;
  if (!validId(id)) notFound();
  const [circuit] = await getData<Circuit>(`/api/circuits/${id}`);
  if (!circuit) notFound();
  return <CircuitProductionPage circuit={circuit} id={id} locale={locale} query={await searchParams} />;
}
