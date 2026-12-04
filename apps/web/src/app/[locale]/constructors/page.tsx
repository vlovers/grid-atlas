import ConstructorDirectory from '@/components/directory/constructor-directory';
import type { CatalogueParams } from '@/lib/catalogue';
import { localizedMetadata } from '@/i18n/metadata';
export const dynamic = 'force-dynamic';
export const generateMetadata = ({ searchParams }: { searchParams: Promise<CatalogueParams> }) => localizedMetadata('constructorsTitle', searchParams);
export default async function Page({ searchParams }: { searchParams: Promise<CatalogueParams> }) {
  return <ConstructorDirectory searchParams={searchParams} />;
}
