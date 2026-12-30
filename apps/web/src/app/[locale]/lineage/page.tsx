import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getData, type CatalogueEntity } from '@/lib/api';
import { localizedMetadata } from '@/i18n/metadata';
import { glossary } from '@/content/glossary';
import { Go, Note, Section, kit } from '@/components/kit';
import tools from '@/components/kit/tools.module.css';
import { personName } from '@/content/names';
import LineageExplorer, { type LineageEdge } from './lineage-explorer';
import styles from './lineage.module.css';

export const dynamic = 'force-dynamic';
/** Until a claim is confirmed there is no lineage to find, so search engines are not sent here. */
export async function generateMetadata(): Promise<Metadata> {
  const [meta, edges] = await Promise.all([localizedMetadata('lineageTitle'), getData<LineageEdge>('/api/lineage/network')]);
  return edges.length ? meta : { ...meta, robots: { index: false, follow: true } };
}
type Query = Record<string, string | string[] | undefined>;
/** What a confirmed claim says. Definitions of the four recorded relations, not examples from history. */
const relations = {
  uk: [['renamed_to', 'Та сама організація далі виступає під іншою назвою.'], ['ownership_transferred_to', 'Команду купує інший власник.'], ['operations_succeeded_by', 'Роботу команди продовжує інша організація.'], ['assets_acquired_by', 'Інша організація отримує базу чи майно. Сама по собі така покупка не робить її спадкоємцем.']],
  en: [['renamed_to', 'The same organisation goes on racing under another name.'], ['ownership_transferred_to', 'Another owner buys the team.'], ['operations_succeeded_by', 'Another organisation carries on the work of the team.'], ['assets_acquired_by', 'Another organisation receives the base or the property. Such a purchase alone does not make it a successor.']],
} as const;

export default async function LineagePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Query> }) {
  const { locale } = await params;
  if (locale !== 'uk' && locale !== 'en') notFound();
  const uk = locale === 'uk', t = await getTranslations('UI'), words = glossary[locale], q = await searchParams;
  const query = typeof q.q === 'string' ? q.q.trim().slice(0, 100) : '';
  const offset = typeof q.offset === 'string' && /^(0|[1-9][0-9]{0,4})$/.test(q.offset) ? Number(q.offset) : 0;
  const [edges, constructors] = await Promise.all([
    getData<LineageEdge>('/api/lineage/network'),
    query ? getData<CatalogueEntity>(`/api/constructors?${new URLSearchParams({ q: query, limit: '13', offset: String(offset) })}`) : Promise.resolve([]),
  ]);
  const pageHref = (value: number) => `/${locale}/lineage?${new URLSearchParams({ q: query, offset: String(value) })}#constructor-discovery`;
  return <div className={kit.page}>
    <header className={tools.top}><div><h1 className={kit.h1}>{t('lineageTitle')}</h1><p className={tools.lead}>{edges.length ? t('lineageLead') : words.lineageEmpty}</p></div></header>
    {edges.length > 0 ? <Section id="lineage-claims" title={words.lineageClaims}><LineageExplorer edges={edges} /></Section>
      : <div className={styles.pending} data-testid="lineage-reviewed-empty" role="status"><b aria-hidden="true">0</b><div><h2>{uk ? 'Підтверджених переходів' : 'Confirmed transitions'}</h2><p>{words.lineageEmptyNote}</p></div></div>}
    <Section id="lineage-method" title={edges.length ? words.lineageSources : uk ? 'Що тут з’явиться' : 'What will appear here'} note={uk ? 'Кожен запис матиме дві команди, вид переходу, рік, якщо його називає джерело, і посилання на це джерело.' : 'Each record will name two teams, the kind of transition, the year if the source gives it, and a link to that source.'}>
      <dl className={styles.kinds}>{relations[locale].map(([key, note]) => <div key={key}><dt>{t(key)}</dt><dd>{note}</dd></div>)}</dl>
    </Section>
    <Section id="constructor-discovery" testId="lineage-archive-search" title={words.constructorSearch} note={words.constructorSearchNote}>
      <form method="get" className={tools.picker} data-plain style={{ marginTop: 0 }}><label>{t('searchLabel')}<input name="q" type="search" defaultValue={query} maxLength={100} placeholder={t('teamPlaceholder')} /></label><button type="submit" className={tools.go}>{t('search')}</button></form>
      <nav className={tools.links} aria-label={words.startConstructor}>{['Ferrari', 'McLaren', 'Lotus'].map(name => <a key={name} href={`/${locale}/lineage?${new URLSearchParams({ q: name })}#constructor-discovery`}>{name}</a>)}{query && <a href={`/${locale}/lineage#constructor-discovery`}>{words.clear}</a>}</nav>
      {constructors.length > 0 && <ul className={tools.starts}>{constructors.slice(0, 12).map(entity => <li key={entity.id}><a href={`/${locale}/constructors/${entity.id}`}><strong>{personName(entity, locale)}</strong><span>{entity.first_season ? entity.first_season === entity.last_season ? entity.first_season : `${entity.first_season}–${entity.last_season}` : words.dossier}</span></a><a href={`/${locale}/atlas?kind=constructor&id=${entity.id}`}>{words.atlas}</a></li>)}</ul>}
      {query && !constructors.length && <p role="status" className={tools.empty}>{words.noResults}</p>}
      <nav className={tools.pages} aria-label={t('cataloguePages')}>{offset > 0 && <a href={pageHref(Math.max(0, offset - 12))}>← {words.previous}</a>}{constructors.length > 12 && offset <= 99987 && <a href={pageHref(offset + 12)}>{words.next} →</a>}</nav>
      <Go href="/constructors">{uk ? 'Усі команди архіву' : 'Every team of the archive'}</Go>
    </Section>
    <Note label={words.sources}><p>{t('lineageCap')}</p><p>{t('sourceIdentities')}</p><p><a className={kit.link} href={`/${locale}/sources`}>{t('sourcesTitle')}</a></p></Note>
  </div>;
}
