import { Fragment } from 'react';
import { editorialVisualDirections } from '@/components/stories/editorial-visuals';
import { editorialEvidenceLinks } from '@/components/stories/editorial-evidence-links';
import { isAiReviewedStory } from '@/components/stories/editorial-publication';
import { editorialOfficialResults } from '@/components/stories/editorial-official-results';
import { editorialSeasonRaceWinners } from '@/components/stories/editorial-season-race-winners';
import Image from 'next/image';
import type { Metadata } from 'next';
import { routeMetadata, withSocial } from '@/lib/seo';
import { notFound } from 'next/navigation';
import { editorialStoryPreviews } from '@/components/stories/editorial-previews';
import { relatedEditorialMoments } from '@/components/stories/editorial-related';
import { draftArticle } from '@/components/stories/editorial-draft-articles';
import { resolveEditorialPeople } from '@/components/stories/editorial-people-resolver';
import { resolveEditorialRaces } from '@/components/stories/editorial-race-resolver';
import { storyRaceContext } from '@/components/stories/editorial-race-context';
import { approvedEditorialPhoto } from '@/components/stories/editorial-media';
import { editorialReaderQuestions } from '@/components/stories/editorial-reader-questions';
import { editorialResultHighlights } from '@/components/stories/editorial-result-highlights';
import { storyArt } from '@/components/stories/story-art';
import { Go, Note, Photo, Section, kit } from '@/components/kit';
import { Outline, OutlineCredit } from '@/components/kit/outline';
import { SectionNav } from '@/components/kit/section-nav';
import { Link } from '@/i18n/navigation';
import styles from '@/components/stories/story.module.css';

type Props = { params: Promise<{ locale: string; slug: string }> };
function resolve(slug: string) { return editorialStoryPreviews.find(item => item.slug === slug); }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const story = resolve(slug);
  if ((locale !== 'uk' && locale !== 'en') || !story) notFound();
  return withSocial(locale, `/stories/moments/${slug}`, { ...routeMetadata(locale, `/stories/moments/${slug}`), title: `${story[locale].title} — Grid Atlas`, description: story[locale].summary, robots: { index: isAiReviewedStory(slug), follow: true } });
}

/** Deliberately separate from the existing /stories/[slug] driver routes.
 *  Unapproved research manuscripts must never be exposed as published articles. */
export default async function EditorialMoment({ params }: Props) {
  const { locale, slug } = await params;
  if (locale !== 'uk' && locale !== 'en') notFound();
  const story = resolve(slug);
  if (!story) notFound();
  const published = isAiReviewedStory(slug);
  const uk = locale === 'uk';
  const copy = story[locale];
  const related = relatedEditorialMoments(slug);
  const siblingLocale = uk ? 'en' : 'uk';
  const chapters = draftArticle(slug, locale);
  const visual = editorialVisualDirections[slug];
  const photo = approvedEditorialPhoto(slug);
  const [protagonists, races, art] = await Promise.all([resolveEditorialPeople(slug), resolveEditorialRaces(slug), storyArt(slug)]);
  const [cover, ...photos] = art.photos, every = Math.max(1, Math.floor((chapters?.length ?? 1) / (photos.length + 1)));
  const people = <><h3 id="story-people">{uk ? 'Дійові особи' : 'The people'}</h3><ul>{protagonists.map(person => <li key={person.externalId}>{person.id ? <Link href={`/drivers/${person.id}`}>{uk ? person.uk : person.en}</Link> : <span>{uk ? person.uk : person.en}</span>}</li>)}</ul></>;
  return <article className={kit.page}>
    <nav className={styles.langs} aria-label={uk ? 'Навігація' : 'Navigation'}><a href={`/${locale}/stories`}>{uk ? 'Усі історії' : 'All stories'}</a><a href={`/${siblingLocale}/stories/moments/${slug}`} hrefLang={siblingLocale} lang={siblingLocale}>{uk ? 'Read in English' : 'Читати українською'}</a></nav>
    <header className={styles.cover}>
      <div><p className={kit.kick}>{story.year}, <span data-testid="story-review-label">{published ? 'AI-reviewed' : (uk ? 'AI-перевірка джерел · чернетка' : 'AI source-check · draft')}</span></p>
        <h1 className={kit.h1}>{copy.title}</h1><p className={kit.lead}>{copy.summary}</p>
        {visual && <p className={styles.motif}>{visual?.motif[locale]}</p>}
        <Go href="#research-chapters">{uk ? 'Читати історію' : 'Read the story'}</Go></div>
      {photo ? <figure className={styles.art} style={{ margin: 0 }}><Image src={photo.src} alt={photo.alt[locale]} width={1200} height={800} sizes="(max-width: 760px) 100vw, 560px" style={{ width: '100%', height: 'auto' }} />
        <figcaption className={kit.caption}>{photo.caption[locale]}. {uk ? 'Фото' : 'Photo'}: {photo.creator}, <a href={photo.sourceUrl} rel="noopener noreferrer">{uk ? 'джерело' : 'source'}</a>, <a href={photo.licenseUrl} rel="noopener noreferrer">{photo.license}</a>. {photo.changes}</figcaption></figure>
        : cover ? <Photo asset={cover} label={copy.title} locale={locale} cover /> : art.layout && <div className={styles.art}><Outline layout={art.layout} width={7} /></div>}
    </header>
    <SectionNav label={uk ? 'Перейти до розділу' : 'Jump to section'} items={[...(chapters ? [{ id: 'research-chapters', label: uk ? 'Історія' : 'The story' }] : []), { id: 'story-races', label: uk ? 'Гонки та результати' : 'Races and results' }, { id: 'official-results', label: uk ? 'Джерела' : 'Sources' }]} />
    {chapters ? <section id="research-chapters" tabIndex={-1} className={styles.read} aria-label={uk ? 'Історія в деталях' : 'The story in depth'} style={{ outline: 'none' }}>
      <div className={styles.prose}>{chapters.map((chapter, index) => <Fragment key={index}><section id={`chapter-${index + 1}`}><h3 id={`chapter-${index + 1}-title`}>{chapter.heading}</h3>{chapter.paragraphs.map((paragraph, p) => <p key={p}>{paragraph}</p>)}</section>
        {(index + 1) % every === 0 && photos[(index + 1) / every - 1] && <div className={styles.photo}><Photo asset={photos[(index + 1) / every - 1]} label={copy.title} locale={locale} /></div>}</Fragment>)}</div>
      <aside className={styles.side} aria-label={uk ? 'Контекст' : 'Context'}><div>
        <nav aria-label={uk ? 'Розділи статті' : 'Article chapters'}><h3>{uk ? 'Розділи' : 'Chapters'}</h3><ol>{chapters.map((chapter, index) => <li key={index}><a href={`#chapter-${index + 1}`}>{chapter.heading}</a></li>)}</ol></nav>
        <div>{people}</div></div></aside>
    </section> : <aside className={`${styles.side} ${kit.section}`}>{people}</aside>}
    <Section id="story-races" title={uk ? 'Гонки, що змінили історію' : 'The races behind the story'}>
      <ol className={styles.races}>{races.map((race, index) => <li key={`${race.year}-${race.round}`}><Outline layout={art.races[index]?.layout} />
        <h3>{race.id ? <Link href={`/races/${race.id}`}>{uk ? race.uk : race.en}</Link> : uk ? race.uk : race.en}</h3><p className={kit.quiet}>{race.year}, {uk ? 'етап' : 'round'} {race.round}</p>
        <p>{storyRaceContext(slug, index, locale)}</p>{!race.id && <p className={kit.quiet}>{uk ? 'Архівне посилання ще не підтверджено.' : 'The archive link is not confirmed yet.'}</p>}</li>)}</ol>
    </Section>
    {slug in editorialResultHighlights && <Section id="result-highlights" title={uk ? 'Що показує протокол' : 'What the result sheet shows'}>
      <ul className={styles.facts}>{editorialResultHighlights[slug as keyof typeof editorialResultHighlights].map(item => <li key={item.id}><b>{item.metric}</b><p>{item[locale]}</p><a href={item.sourceUrl} rel="noopener noreferrer" target="_blank">{uk ? 'Протокол F1' : 'F1 classification'}</a></li>)}</ul>
      <p className={kit.caption}>{published ? (uk ? 'Дані з офіційних протоколів Формули-1.' : 'Results from official Formula 1 classifications.') : (uk ? 'Дані з офіційного протоколу. Редакційна перевірка всього тексту триває.' : 'Official classification data. The full manuscript still awaits editorial review.')}</p>
    </Section>}
    <div className={styles.more}>
      {['massa-2008', 'brawn-2009'].includes(slug) && <details aria-labelledby="season-winners"><summary id="season-winners">{uk ? 'Усі переможці сезону' : 'Every race winner that season'}</summary>
        <p>{uk ? 'Повна хронологія перемог за офіційними підсумками Формули-1.' : 'The complete season victory sequence, from the official Formula 1 results archive.'}</p>
        <ol className={styles.winners}>{editorialSeasonRaceWinners.filter(race => race.year === (slug === 'massa-2008' ? 2008 : 2009)).map(race => <li key={race.id}><strong>{race.grandPrix[locale]}</strong><br />{race.winner[locale]}, {race.constructor}, {race.laps} {uk ? 'кіл' : 'laps'}
          <h3>{race.editorialChapter[locale].title}</h3><p>{race.editorialMoment[locale]}</p><p>{race.editorialChapter[locale].detail}</p><p className={kit.quiet}>{race.editorialSignificance[locale]}</p></li>)}</ol>
        <a className={kit.link} href={slug === 'massa-2008' ? 'https://www.formula1.com/en/results/2008/races' : 'https://www.formula1.com/en/results/2009/races'} target="_blank" rel="noopener noreferrer">{uk ? 'Джерело: офіційні результати F1' : 'Source: official F1 results'}</a></details>}
      {slug in editorialReaderQuestions && <details aria-labelledby="reader-questions"><summary id="reader-questions">{uk ? 'Що варто знати' : 'What to know'}</summary>
        {editorialReaderQuestions[slug as keyof typeof editorialReaderQuestions].map((item, index) => <details key={index}><summary>{item[locale].question}</summary><p>{item[locale].answer}</p></details>)}</details>}
    </div>
    <Section id="official-results" title={uk ? 'Джерела' : 'Sources'}>
      <div className={styles.facts}><div className={styles.plain}><h3 className={kit.kick}>{uk ? 'Офіційні результати' : 'Official race results'}</h3><ul>{(editorialOfficialResults[slug] ?? []).map(source => <li key={source.year}><a href={source.url} target="_blank" rel="noopener noreferrer">{uk ? `Сезон ${source.year}, Formula 1` : `${source.year} season, Formula 1`}</a></li>)}</ul></div>
        <div className={styles.plain}><h3 className={kit.kick}>{uk ? 'Історичні джерела цієї статті' : 'Historical sources for this story'}</h3><ul>{(editorialEvidenceLinks[slug] ?? []).map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a></li>)}</ul></div></div>
      <Note label={uk ? 'Статус матеріалу' : 'Article status'}><p id="preview-status">{published ? (uk ? 'Текст перевірено за джерелами за участю ШІ (AI-reviewed).' : 'The text was checked against its sources with AI assistance (AI-reviewed).') : (uk ? 'Стаття проходить фінальну перевірку джерел; публікацію ще не затверджено.' : 'Source review is still in progress; publication has not yet been approved.')}</p>
        <p><OutlineCredit layouts={[art.layout, ...art.races.map(r => r.layout)]} locale={locale} /></p></Note>
    </Section>
    <Section id="related-moments" title={uk ? 'Читати далі' : 'Keep reading'}><ul className={kit.more}>{related.map(item => <li key={item.slug}><Link href={`/stories/moments/${item.slug}`}><h3>{item[locale].title}</h3><p>{item[locale].summary}</p></Link></li>)}</ul></Section>
  </article>;
}
