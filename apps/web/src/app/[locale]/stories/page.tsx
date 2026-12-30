import type { Metadata } from 'next';
import { seasonHeadlines } from '@/components/editorial/race-story-data';
import { Go, Note, Photo, Section, kit } from '@/components/kit';
import { Outline, OutlineCredit } from '@/components/kit/outline';
import { TabReader } from '@/components/kit/tabs';
import tools from '@/components/kit/tools.module.css';
import { seasonCalendar, storyArt } from '@/components/stories/story-art';
import { editorialStoryPreviews } from '@/components/stories/editorial-previews';
import { isAiReviewedStory } from '@/components/stories/editorial-publication';
import { releasePilots, journeyYears } from '@/components/stories/release-model';
import { resolveReleaseDriver } from '@/components/stories/release-data';
import styles from '@/components/stories/story.module.css';
import { knownName } from '@/content/known-name';
import { grandPrix, plural, sentences, yearRanges } from '@/content/names';
import { Link } from '@/i18n/navigation';
import { getData, type Season } from '@/lib/api';
import { routeMetadata, withSocial, pageStructuredData, serializeJsonLd, siteOrigin } from '@/lib/seo';

export const dynamic = 'force-dynamic';
// A manuscript whose review no longer matches its text is neither linked nor served.
const reviewed = editorialStoryPreviews.filter(story => isAiReviewedStory(story.slug));
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ decade?: string | string[] }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params, uk = locale === 'uk';
  return withSocial(locale, '/stories', { ...routeMetadata(locale, '/stories'), title: uk ? 'Історії' : 'Stories', description: uk ? 'Суперництва, дощові гонки й несподівані перемоги: історії Формули-1 за джерелами.' : 'Rivalries, races in the rain and unexpected wins: sourced stories of Formula 1.' });
}
export default async function Stories({ params, searchParams }: Props) {
  const { locale: raw } = await params, locale = raw === 'en' ? 'en' : 'uk', uk = locale === 'uk', asked = (await searchParams).decade;
  const [items, art, seasons] = await Promise.all([
    Promise.all(releasePilots.map(async pilot => ({ pilot, data: await resolveReleaseDriver(pilot.slug, locale) }))),
    Promise.all(reviewed.map(story => storyArt(story.slug))), getData<Season>('/api/seasons'),
  ]);
  const decades = [...new Set(seasons.map(s => Math.floor(s.year / 10) * 10))].sort((a, b) => a - b), decade = decades.includes(Number(asked)) ? Number(asked) : decades.includes(1980) ? 1980 : decades[0];
  // A headline is shown only for a race that the archive holds.
  const told = (await Promise.all(seasons.filter(s => Math.floor(s.year / 10) * 10 === decade).map(async ({ year }) => {
    const [heads, races] = await Promise.all([seasonHeadlines(year), seasonCalendar(year)]);
    return { year, rows: heads.flatMap(h => { const race = races.find(r => r.round === h.round); return race?.external_layout_id ? [{ id: race.id, name: grandPrix({ ...race, season_year: year }, locale), title: h.title[locale] }] : []; }) };
  }))).filter(s => s.rows.length).sort((a, b) => a.year - b.year);
  const origin = siteOrigin(), title = uk ? 'Історії' : 'Stories', [first, ...rest] = reviewed;
  const picture = (index: number, label: string) => { const { photo, layout } = art[index]; return photo ? <Photo asset={photo} label={label} locale={locale} described={art[index].elsewhere.has(photo.id)} frame={index ? 'gallery' : undefined} sizes={index ? '(max-width: 700px) 100vw, 30vw' : undefined} /> : <Outline layout={layout} width={index ? 9 : 7} />; };
  return <div className={kit.page}>
    {origin && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageStructuredData(origin, locale, [{ name: 'Grid Atlas', path: '/' }, { name: title, path: '/stories' }], title)) }} />}
    <header className={tools.top}><div><h1 className={kit.h1}>{title}</h1><p className={tools.lead}>{uk ? 'Поворотні моменти, сміливі рішення та гонки, які хочеться згадувати.' : 'Turning points, bold decisions and races worth remembering.'}</p></div></header>
    {first && <section className={styles.lead} aria-labelledby="lead-story"><div><p className={kit.kick}>{first.year}</p><h2 id="lead-story"><Link href={`/stories/moments/${first.slug}`}>{first[locale].title}</Link></h2><p>{first[locale].summary}</p><Go href={`/stories/moments/${first.slug}`}>{uk ? 'Читати історію' : 'Read the story'}</Go></div><div className={styles.art}>{picture(0, first[locale].title)}</div></section>}
    {rest.length > 0 && <Section id="stories-moments" title={uk ? 'Гонка, рішення, наслідок' : 'A race, a decision, a consequence'}>
      <ul className={styles.shelf}>{rest.map((story, i) => <li key={story.slug}><div className={styles.art}>{picture(i + 1, story[locale].title)}</div><p>{story.year}</p><h3><Link href={`/stories/moments/${story.slug}`}>{story[locale].title}</Link></h3><p>{sentences(story[locale].summary, 2)}</p></li>)}</ul>
    </Section>}
    {told.length > 0 && <Section id="stories-races" title={uk ? 'Історії всіх Гран-прі' : 'A story for every Grand Prix'} more={<Go href="/races">{uk ? 'Усі гонки' : 'All races'}</Go>}>
      <nav className={kit.chips} style={{ marginBottom: 22 }} aria-label={uk ? 'Десятиліття' : 'Decade'}>{decades.map(d => <a key={d} href={`/${locale}/stories?decade=${d}#stories-races`} aria-current={d === decade ? 'true' : undefined}>{uk ? `${d}-ті` : `${d}s`}</a>)}</nav>
      <TabReader key={decade} id="stories-season" label={uk ? 'Сезон' : 'Season'} items={told.map(season => ({ key: String(season.year), mark: season.year, name: plural(season.rows.length, locale, ['історія', 'історії', 'історій'], ['story', 'stories']), panel: <><h3><Link href={`/seasons/${season.year}`}>{uk ? `Сезон ${season.year}` : `The ${season.year} season`}</Link></h3><ul className={styles.seasonStories}>{season.rows.map(row => <li key={row.id}><Link href={`/races/${row.id}#race-story`}><span>{row.name}</span><b>{row.title}</b></Link></li>)}</ul></> }))} />
    </Section>}
    <Section id="stories-careers" title={uk ? 'Історії пілотів' : 'Driver stories'} note={uk ? 'П’ять кар’єр за протоколами гонок' : 'Five careers through the race records'}>
      <div className={styles.careers}>{items.map(({ pilot, data }) => <article key={pilot.slug}><h3>{data ? <Link href={`/stories/${pilot.slug}`}>{knownName('driver', data.profile.name, locale)}</Link> : pilot.slug}</h3><p>{data ? pilot.prompt[locale] : uk ? 'Цього пілота ще немає в імпортованому архіві.' : 'This driver is not in the imported archive yet.'}</p><p>{data && yearRanges(journeyYears(pilot, data.career.participation))}</p></article>)}</div>
    </Section>
    <Note label={uk ? 'Джерела та пояснення' : 'Sources and reading notes'}><p>{uk ? 'Історичні тексти додаються лише після перевірки кожної мови. Їх перевірено за участю ШІ; перевірка ШІ не є людським редакційним схваленням.' : 'Historical writing is added only after each language has been checked with AI assistance. AI review does not constitute human editorial approval.'}</p><p>{uk ? 'Записи результатів не є підтвердженням контрактів або офіційних стартів. Прогалини не доводять відсутності участі.' : 'Result entries do not establish contracts or official starts. Missing records do not prove nonparticipation.'}</p><p><OutlineCredit layouts={art.map(a => a.layout)} locale={locale} /> <Link className={kit.link} href="/sources">{uk ? 'Джерела даних' : 'Data sources'}</Link></p></Note>
  </div>;
}
