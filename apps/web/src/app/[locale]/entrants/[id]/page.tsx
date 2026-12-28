import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { Go, Section, kit } from '@/components/kit';
import tools from '@/components/kit/tools.module.css';
import { getData } from '@/lib/api';

export const dynamic = 'force-dynamic';
type Entrant = { id: string; name: string; external_id: string };
type Edge = { id: string; subject_id: string; subject_name: string; object_id: string; object_name: string; relation_type: string; effective_year: number | null; source_url: string; source_title: string; source_publisher: string; evidence_note: string };
type Props = { params: Promise<{ id: string }> };
const valid = (id: string) => /^[1-9][0-9]*$/.test(id) && Number(id) <= 2147483647;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations('UI');
  const { id } = await params;
  if (!valid(id)) return { title: t('entrantMissing') };
  const data = await getData<Entrant>(`/api/entrants/${id}`);
  return { title: data[0] ? `${data[0].name} — ${t('entrant')}` : t('entrantMissing') };
}
export default async function EntrantPage({ params }: Props) {
  const t = await getTranslations('UI');
  const { id } = await params;
  if (!valid(id)) notFound();
  const [entities, edges] = await Promise.all([
    getData<Entrant>(`/api/entrants/${id}`),
    getData<Edge>(`/api/entrants/${id}/lineage`),
  ]);
  const labels: Record<string,string> = { renamed_to: t('renamed_to'), assets_acquired_by: t('assets_acquired_by'), operations_succeeded_by: t('operations_succeeded_by') };
  const entrant = entities[0];
  if (!entrant) notFound();
  return <div className={kit.page}>
    <header className={tools.top}><div><p className={kit.kick}>{t('entrant')}</p><h1 className={kit.h1}>{entrant.name}</h1><p className={tools.lead}>{t('entrantLead')}</p></div></header>
    <Section id="entrant-relations" title={t('verifiedRelations')}>
      {edges.length ? <ul className={kit.more}>{edges.map(edge => <li key={edge.id}><h3><Link href={`/entrants/${edge.subject_id}`}>{edge.subject_name}</Link> → <Link href={`/entrants/${edge.object_id}`}>{edge.object_name}</Link></h3>
        <p>{labels[edge.relation_type] ?? edge.relation_type}, {edge.effective_year ?? t('unknownYear')}. {edge.evidence_note}</p><p><a className={kit.link} href={edge.source_url} target="_blank" rel="noopener noreferrer">{t('source')}: {edge.source_title}, {edge.source_publisher}</a></p></li>)}</ul> : <p>{t('noEntrantRelations')}</p>}
      <Go href="/constructors">{t('constructorCatalogue')}</Go>
    </Section>
    <p className={kit.caption}>F1DB: {entrant.external_id}</p>
  </div>;
}
