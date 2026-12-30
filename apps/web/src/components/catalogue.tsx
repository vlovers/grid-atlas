import { Suspense } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import { archiveCopy } from '@/components/editorial/archive-copy';
import { ArchiveStoryJourneys } from '@/components/editorial/archive-story-journeys';
import { ArchiveFeatures } from '@/components/editorial/archive-features';
import { CircuitCatalogueFeatures } from '@/components/editorial/circuit-catalogue-features';
import { kit, photosOf } from '@/components/kit';
import { ShowAll } from '@/components/kit/show-all';
import { CatalogueFace } from './atlas/catalogue-face';
import { Outline, OutlineCredit } from '@/components/kit/outline';
import { atlasCopy } from '@/components/atlas/copy';
import styles from './atlas/catalogue.module.css';
import { circuitName, countryList, countryName, decimal, number, personName, plural } from '@/content/names';
import { getPathname } from '@/i18n/navigation';
import { getData, type CatalogueEntity } from '@/lib/api';
import { catalogueParams, pageHref, MAX_OFFSET, PAGE_SIZE, PICTURE_PAGE_SIZE, type CatalogueFilters, type CatalogueParams } from '@/lib/catalogue';

type Props = { path: '/drivers' | '/constructors' | '/circuits'; title: string; description: string; searchParams: Promise<CatalogueParams> };
const DECADES = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];

/** One catalogue for the three kinds. Search and filters are plain GET addresses, so every view can be shared and works without scripts. */
export default async function Catalogue({ path, title, description, searchParams }: Props) {
  const t = await getTranslations('UI'), locale = await getLocale() as 'uk' | 'en', uk = locale === 'uk', copy = atlasCopy[locale], a = archiveCopy[locale];
  const kind = path.slice(1) as 'drivers' | 'constructors' | 'circuits', people = kind !== 'circuits', home = getPathname({ locale, href: path });
  const { page, offset, size, q, filters, view } = catalogueParams(await searchParams, people), { decade, achievement, place, sort } = filters, order = !people && (sort === 'wins' || sort === 'titles') ? undefined : sort;
  const query = new URLSearchParams({ limit: String(size), offset: String(offset), q, ...(decade ? { from: decade, to: String(Number(decade) + 9) } : {}), ...(people && achievement ? { achievement } : {}), ...(place ? { place } : {}), ...(order ? { sort: order } : {}) });
  const records = await getData<CatalogueEntity>(`/api${path}?${query}`);
  query.set('limit', '1');
  query.set('offset', String(offset + size));
  const next = records.length === size && offset + size <= MAX_OFFSET && (await getData<CatalogueEntity>(`/api${path}?${query}`)).length > 0;
  const to = (change: CatalogueFilters) => getPathname({ locale, href: pageHref(path, 1, q, { ...filters, ...change }, view) }), filtered = Object.keys(filters).length > 0;
  const chip = (label: string, change: CatalogueFilters, on: boolean) => <a key={label} href={to(change)} aria-current={on ? 'true' : undefined}>{label}</a>;
  const name = (r: CatalogueEntity) => kind === 'drivers' ? personName(r, locale) : kind === 'circuits' ? circuitName(r, locale) : r.common_name ?? r.name;
  const facts = (r: CatalogueEntity) => [r.titles ? plural(r.titles, locale, ['титул', 'титули', 'титулів'], ['title', 'titles']) : null, r.wins ? plural(r.wins, locale, ['перемога', 'перемоги', 'перемог'], ['win', 'wins']) : null, r.races !== undefined && plural(r.races, locale, ['гонка', 'гонки', 'гонок'], ['race', 'races']), r.last_layout && `${decimal(r.last_layout.length_km, locale)} ${uk ? 'км' : 'km'}`].filter(Boolean).join(', ');
  const period = (r: CatalogueEntity) => r.first_season ? r.first_season === r.last_season ? r.first_season : `${r.first_season}–${r.last_season}` : uk ? 'немає результатів гонок' : 'no race results';
  const orders: [string, string | undefined][] = [[uk ? 'За назвою' : 'By name', undefined], ...(people ? [[uk ? 'За титулами' : 'By titles', 'titles'], [uk ? 'За перемогами' : 'By wins', 'wins']] as [string, string][] : []), [uk ? 'За кількістю гонок' : 'By races', 'races'], [uk ? 'Від найдавніших' : 'Earliest first', 'first'], [uk ? 'Від найновіших' : 'Latest first', 'last']];
  const pictures = people && !view ? new Map(records.map(r => [r.id, photosOf({ type: kind === 'drivers' ? 'driver' : 'constructor', id: r.external_id }).find(a => kind === 'drivers' || a.image.width! > a.image.height!)])) : null;
  const credits = pictures ? records.flatMap(r => { const asset = pictures.get(r.id); return asset ? [{ id: r.id, name: name(r), asset }] : []; }) : [];
  return <div className={kit.page} data-testid={`${kind === 'drivers' ? 'driver' : kind}-catalogue`}>
    <header className={styles.top} data-testid="editorial-hero"><h1 className={kit.h1}>{title}</h1><p className={kit.lead}>{description}</p></header>
    <form className={styles.search} action={home} role="search"><label htmlFor="catalogue-query">{t('searchLabel')}</label><div><input id="catalogue-query" name="q" type="search" defaultValue={q} maxLength={100} placeholder={t('searchPlaceholder')} /><button type="submit">{t('search')}</button></div>{view && <input type="hidden" name="view" value={view} />}{q && <a className={kit.link} href={getPathname({ locale, href: pageHref(path, 1, '', {}, view) })}>{t('resetSearch')}</a>}</form>
    <div className={styles.filters}>
      <nav className={kit.chips} aria-label={uk ? 'Десятиліття' : 'Decade'}>{chip(uk ? 'Усі роки' : 'All years', { decade: undefined }, !decade)}{DECADES.map(d => chip(uk ? `${d}-ті` : `${d}s`, { decade: String(d) }, decade === String(d)))}</nav>
      {people && <nav className={kit.chips} aria-label={uk ? 'Досягнення' : 'Achievement'}>{chip(uk ? 'Усі' : 'Everyone', { achievement: undefined }, !achievement)}{chip(uk ? 'З перемогами' : 'Race winners', { achievement: 'winner' }, achievement === 'winner')}{chip(uk ? 'Чемпіони' : 'Champions', { achievement: 'champion' }, achievement === 'champion')}</nav>}
      <nav className={kit.chips} aria-label={uk ? 'Порядок' : 'Order'}>{orders.map(([label, value]) => chip(label, { sort: value }, order === value))}</nav>
      <form method="get" action={home} className={styles.place}><label htmlFor="catalogue-place">{uk ? 'Країна' : 'Country'}</label><select id="catalogue-place" name="place" defaultValue={place ?? ''}><option value="">{uk ? 'Усі країни' : 'All countries'}</option>{countryList.map(c => [c, countryName(c, locale)!]).sort((x, y) => x[1].localeCompare(y[1], locale)).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        {Object.entries({ q, decade, achievement, sort, view }).map(([key, value]) => value && <input key={key} type="hidden" name={key} value={value} />)}<button type="submit">{uk ? 'Застосувати' : 'Apply'}</button></form>
    </div>
    {people && <nav className={`${kit.chips} ${styles.views}`} aria-label={uk ? 'Вигляд каталогу' : 'Catalogue view'}>{([[uk ? 'Фотографії' : 'Pictures', undefined], [uk ? 'Список' : 'List', 'list']] as const).map(([label, value]) => <a key={label} href={getPathname({ locale, href: pageHref(path, Math.floor(offset / (value ? PAGE_SIZE : PICTURE_PAGE_SIZE)) + 1, q, filters, value) })} aria-current={view === value ? 'true' : undefined}>{label}</a>)}</nav>}
    <p role="status" className={styles.status}>{t('catalogueStatus', { page, count: records.length })}{q && `. ${t('queryStatus', { query: q })}`}{records.length > 0 && <>. {copy.range}: {number(offset + 1, locale)}–{number(offset + records.length, locale)}. {next ? copy.more : copy.final}</>}{filtered && <> <a className={kit.link} href={getPathname({ locale, href: pageHref(path, 1, q, {}, view) })}>{uk ? 'Скинути фільтри' : 'Clear filters'}</a></>}</p>
    {records.length ? <ShowAll total={records.length} limit={100} phone={pictures ? 24 : 100} more={uk ? `Показати всіх на сторінці: ${records.length}` : `Show everyone on this page: ${records.length}`} less={uk ? 'Згорнути' : 'Show fewer'}><div data-items className={`driver-grid ${styles.index}`} data-kind={kind} data-view={people ? view ?? 'pictures' : undefined}>{records.map(r => <a href={getPathname({ locale, href: `${path}/${r.id}` })} key={r.id}>{kind === 'circuits' && <Outline layout={r.last_layout?.id} width={16} />}{pictures && <CatalogueFace asset={pictures.get(r.id)} name={name(r)} kind={kind as 'drivers' | 'constructors'} />}<h2>{name(r)}</h2><p>{[countryName(kind === 'drivers' ? r.nationality : r.country, locale), period(r)].filter(Boolean).join(', ')}</p>{(r.races ?? 0) > 0 && <p>{facts(r)}</p>}</a>)}</div></ShowAll>
      : <p className={styles.empty}>{q || filtered ? t('noMatches') : t('noRecords')}</p>}
    {kind === 'circuits' && records.length > 0 && <p className={kit.caption}><OutlineCredit layouts={records.map(r => r.last_layout?.id)} locale={locale} /></p>}
    {credits.length > 0 && <details className={`${kit.note} ${styles.credits}`} data-testid="catalogue-credits"><summary>{uk ? `Автори й ліцензії фотографій: ${credits.length}` : `Photographers and licences: ${credits.length}`}</summary><ul>{credits.map(c => <li key={c.id}>{c.name}: <a href={c.asset.source_url!} rel="noreferrer">{c.asset.creator}</a>, <a href={c.asset.license.url!} rel="license noreferrer">{c.asset.license.identifier}</a></li>)}</ul></details>}
    <nav className={styles.pages} aria-label={t('cataloguePages')}>
      {page > 1 && <a className={kit.go} href={getPathname({ locale, href: pageHref(path, page - 1, q, filters, view) })}>← {t('previous')}</a>}
      {next && <a className={kit.go} href={getPathname({ locale, href: pageHref(path, page + 1, q, filters, view) })}>{t('next')} →</a>}
    </nav>
    {page === 1 && !q && !filtered && records.length > 0 && <Suspense fallback={<p role="status">{a.loading}</p>}>{kind === 'circuits' ? <CircuitCatalogueFeatures fallback={records} locale={locale} /> : <ArchiveFeatures kind={kind} fallback={records} locale={locale} />}</Suspense>}
    {page === 1 && !q && !filtered && kind !== 'circuits' && <ArchiveStoryJourneys kind={kind} locale={locale} />}
    <details className={kit.note}><summary>{uk ? 'Про статистику' : 'About these figures'}</summary><p>{kind === 'circuits' ? (uk ? 'Пораховано етапи в календарях F1DB. Незавершений сезон може містити майбутні гонки без результатів.' : 'Counts use F1DB calendar events. An incomplete season may include future races without results.') : (uk ? 'Гонки — різні Гран-прі з результатом, зокрема сходи та випадки без старту; це не кількість офіційних стартів. Спільні автомобілі не подвоюють перемоги. Титули наведено лише за підсумковими заліками F1DB; відсутній залік не означає відсутність титулів.' : 'Races count distinct Grands Prix with a result, including retirements and non-starts; these are not official starts. Shared drives do not double wins. Titles use final F1DB standings only; missing standings do not establish an absence of titles.')}</p></details>
  </div>;
}
