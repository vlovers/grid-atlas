import { Fragment, type ReactNode } from 'react';
import { linked } from '@/components/editorial/season-history';
import type { RaceStory as Story } from '@/components/editorial/race-story-bundle';
import { Note, Photo } from '@/components/kit';
import type { MediaAsset } from '@/components/media/registry';
import styles from './race.module.css';

/** The story of one Grand Prix; plain text and references, no HTML or Markdown execution. Approved photographs stand between the parts. */
export function RaceStory({ story, locale, address, photos, label, aside }: {
  story: Story; locale: 'en' | 'uk'; address: Map<string, string>; photos: readonly MediaAsset[]; label: string; aside: ReactNode;
}) {
  const uk = locale === 'uk', references = [...new Map(story.sections.flatMap(s => s.sources).map(s => [s.url, s])).values()];
  const every = Math.max(1, Math.floor(story.sections.length / (photos.length + 1)));
  return <section id="race-story" tabIndex={-1} className={styles.story} data-testid="race-story" data-race={story.race} aria-labelledby="race-story-title">
    <h2 id="race-story-title">{story.sections[0].title[locale]}</h2>
    <aside className={styles.aside} aria-label={uk ? 'Контекст' : 'Context'}><div>{aside}</div></aside>
    <div style={{ gridColumn: 1, gridRow: 2 }}>
      {story.sections.map((section, index) => { const photo = (index + 1) % every === 0 ? photos[(index + 1) / every - 1] : undefined; return <Fragment key={section.id}><article id={section.id} data-testid="race-story-section">
        {index > 0 && <h3>{section.title[locale]}</h3>}
        {linked(section.body[locale], section.links[locale], address)}
        <p className={styles.cite}>{uk ? 'Джерела' : 'Sources'}:{' '}{section.sources.map((source, i) => <span key={source.url}>{i > 0 ? ', ' : ''}<a href={source.url} rel="noreferrer">{source.publisher}</a></span>)}</p>
      </article>{photo && <div className={styles.inline}><Photo asset={photo} label={label} locale={locale} /></div>}</Fragment>; })}
      <Note label={`${uk ? 'Джерела тексту' : 'Sources of the text'}: ${references.length}`}>
        <ol>{references.map(source => <li key={source.url}><a href={source.url} rel="noreferrer">{source.title}</a>, {source.publisher}. {uk ? 'Переглянуто' : 'Accessed'} <time dateTime={source.accessed_on}>{source.accessed_on}</time></li>)}</ol>
        <p data-testid="race-story-verification">{uk ? `Текст написано й перевірено за джерелами за участю ШІ; результати звірено з F1DB ${story.dataset_release}.` : `Written and checked against its sources with AI assistance; results compared with F1DB ${story.dataset_release}.`}</p>
      </Note>
    </div>
  </section>;
}
