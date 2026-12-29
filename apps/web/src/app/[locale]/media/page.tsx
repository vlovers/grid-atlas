import type { Metadata } from 'next';
import { Go, kit } from '@/components/kit';
import tools from '@/components/kit/tools.module.css';
import { libraryPage, publishedMedia, readLibraryFilter, type LibraryFilter } from '@/components/media/library';
import { MediaGallery } from '@/components/media/gallery';
import { viewOf } from '@/components/media/presentation';
import { getPathname } from '@/i18n/navigation';
import { subjectLinks } from '@/components/media/subject-links';
import { routeMetadata, withSocial } from '@/lib/seo';
import { plural } from '@/content/names';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
/** Without a published picture there is nothing to index. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params, uk = locale === 'uk', open = publishedMedia().length > 0;
  return withSocial(locale, '/media', { ...routeMetadata(locale, '/media', !open), title: uk ? 'Фотоархів' : 'Photo archive', description: uk ? 'Фотографії Формули-1 з перевіреним походженням, автором і ліцензією.' : 'Formula 1 photographs with a checked origin, author and licence.' });
}
const kinds = { uk: { race: 'Гран-прі', driver: 'Пілоти', constructor: 'Команди', circuit: 'Траси' }, en: { race: 'Grands Prix', driver: 'Drivers', constructor: 'Teams', circuit: 'Circuits' } };

export default async function MediaLibrary({ params, searchParams }: Props) {
  const { locale: raw } = await params, locale = raw === 'en' ? 'en' : 'uk', uk = locale === 'uk', filter = readLibraryFilter(await searchParams), assets = publishedMedia();
  const { items, total, page, pages, types, decades } = libraryPage(assets, filter), links = await subjectLinks(items.map(a => a.subject), locale);
  const href = (change: LibraryFilter) => { const next = { ...filter, page: undefined, ...change }, q = new URLSearchParams(Object.entries(next).flatMap(([k, v]) => v === undefined ? [] : [[k, String(v)]])); return `/${locale}/media${q.size ? `?${q}` : ''}`; };
  return <div className={kit.page} data-testid="media-library">
    <header className={tools.top}><div><h1 className={kit.h1}>{uk ? 'Фотоархів' : 'Photo archive'}</h1><p className={tools.lead}>{uk ? 'Під знімком – автор і ліцензія. Відкрийте його, щоб побачити історію, першоджерело та зміни.' : 'Under a picture: its author and licence. Open it for the story, the original source and the changes.'}</p></div></header>
    {assets.length === 0 ? <div className={tools.notice} role="status" style={{ marginTop: 34 }}><h2>{uk ? 'Архів готується' : 'The archive is being prepared'}</h2><p>{uk ? 'Знімки з’являться тут і на сторінках гонок, пілотів, команд і трас, щойно людина підтвердить, що на них зображено і чи можна їх публікувати.' : 'Pictures will appear here and on the pages of races, drivers, teams and circuits as soon as a person has confirmed what they show and that they may be published.'}</p><Go href="/sources">{uk ? 'Правила джерел' : 'Source rules'}</Go></div> : <>
      <nav className={kit.chips} style={{ marginTop: 26 }} aria-label={uk ? 'Що на знімку' : 'What the picture shows'}><a href={href({ type: undefined })} aria-current={!filter.type ? 'true' : undefined}>{uk ? 'Усе' : 'Everything'}</a>{types.map(type => <a key={type} href={href({ type })} aria-current={filter.type === type ? 'true' : undefined}>{kinds[locale][type]}</a>)}</nav>
      {decades.length > 1 && <nav className={kit.chips} aria-label={uk ? 'Десятиліття' : 'Decade'}><a href={href({ decade: undefined })} aria-current={filter.decade === undefined ? 'true' : undefined}>{uk ? 'Усі роки' : 'All years'}</a>{decades.map(d => <a key={d} href={href({ decade: d })} aria-current={filter.decade === d ? 'true' : undefined}>{uk ? `${d}-ті` : `${d}s`}</a>)}</nav>}
      <p role="status" className={kit.quiet}>{uk ? plural(total, locale, ['фотографія', 'фотографії', 'фотографій'], ['', '']) : plural(total, locale, ['', '', ''], ['photograph', 'photographs'])}</p>
      <div style={{ marginTop: 14 }}><MediaGallery all assets={items} views={Object.fromEntries(items.map(asset => [asset.id, viewOf(asset)]))} links={Object.fromEntries([...links].map(([key, link]) => [key, { ...link, href: getPathname({ locale, href: link.href }) }]))} label={uk ? 'Фотоархів' : 'Photo archive'} locale={locale} /></div>
      {pages > 1 && <nav className={tools.pages} aria-label={uk ? 'Сторінки' : 'Pages'}>{page > 1 && <a href={href({ page: page - 1 })}>← {uk ? 'Назад' : 'Previous'}</a>}<span>{page} / {pages}</span>{page < pages && <a href={href({ page: page + 1 })}>{uk ? 'Далі' : 'Next'} →</a>}</nav>}
    </>}
  </div>;
}
