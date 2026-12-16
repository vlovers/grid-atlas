import { TechnicalCatalogue, catalogueMetadata, localeValue } from '@/components/technical/pages';
import type { TechnicalSearch } from '@/lib/technical-api';
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<TechnicalSearch> };
export async function generateMetadata({ params, searchParams }: Props) { return catalogueMetadata(localeValue((await params).locale), 'engine-manufacturers', await searchParams); }
export default async function Page({ params, searchParams }: Props) { return <TechnicalCatalogue locale={localeValue((await params).locale)} kind="engine-manufacturers" search={await searchParams} />; }
