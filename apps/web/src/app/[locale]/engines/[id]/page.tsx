import { TechnicalDossier, detailMetadata, localeValue } from '@/components/technical/pages';
import type { TechnicalSearch } from '@/lib/technical-api';
type Props = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<TechnicalSearch> };
export async function generateMetadata({ params, searchParams }: Props) { const p = await params; return detailMetadata(localeValue(p.locale), 'engines', p.id, await searchParams); }
export default async function Page({ params, searchParams }: Props) { const p = await params; return <TechnicalDossier locale={localeValue(p.locale)} kind="engines" id={p.id} search={await searchParams} />; }
