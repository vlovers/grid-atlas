import { Link } from '@/i18n/navigation';
import { SectionHeading } from './primitives';
import { linked } from './season-history';
import type { RaceStory as Story } from './race-story-bundle';
import styles from './constructor-history.module.css';

/** The story of one Grand Prix; plain text and references, no HTML or Markdown execution. */
export function RaceStory({ story, locale, address, links, next }: {
  story: Story; locale: 'en' | 'uk'; address: Map<string, string>;
  links: { href: string; label: string }[]; next: { href: string; label: string }[];
}) {
  const uk = locale === 'uk', short = story.sections.length === 1;
  const references = [...new Map(story.sections.flatMap(s => s.sources).map(s => [s.url, s])).values()];
  return <section id="race-story" className={styles.history} data-testid="race-story" data-race={story.race}>
    <SectionHeading id="race-story-title" kicker={uk ? 'ІСТОРІЯ ГРАН-ПРІ' : 'THE STORY OF THE GRAND PRIX'} title={story.sections[0].title[locale]} />
    <div className={styles.layout}>
      <div className={styles.chapters}>
        {story.sections.map((section, index) => <article id={section.id} key={section.id} className={styles.chapter} data-testid="race-story-section">
          {index > 0 && <header><span className={styles.number} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span><h3>{section.title[locale]}</h3></header>}
          {linked(section.body[locale], section.links[locale], address)}
          <p className={styles.citations}>{uk ? 'Джерела' : 'Sources'}:{' '}{section.sources.map((source, i) => <span key={source.url}>
            {i > 0 ? ' · ' : ''}<a href={source.url} rel="noreferrer">{source.publisher} ↗</a>
          </span>)}</p>
        </article>)}
      </div>
      <aside className={styles.aside} aria-label={uk ? 'Контекст і джерела' : 'Context and sources'}>
        {!short && <><p className={styles.label}>{uk ? 'У ЦІЙ ІСТОРІЇ' : 'IN THIS STORY'}</p>
          <nav aria-label={uk ? 'Розділи історії' : 'Story chapters'}><ol>{story.sections.map(section => <li key={section.id}><a href={`#${section.id}`}>{section.title[locale]}</a></li>)}</ol></nav></>}
        {[{ label: uk ? 'СЕЗОН І ТРАСА' : 'SEASON AND CIRCUIT', items: links }, { label: uk ? 'ЧИТАЙТЕ ДАЛІ' : 'READ NEXT', items: next }].filter(g => g.items.length).map(group => <div key={group.label}>
          <p className={styles.label}>{group.label}</p><ul className={styles.connections}>{group.items.map(link => <li key={link.href}><Link href={link.href}>{link.label} ↗</Link></li>)}</ul></div>)}
        <p className={styles.disclosure} data-testid="race-story-verification">{uk
          ? `Текст написано й перевірено за джерелами за участю ШІ; результати звірено з F1DB ${story.dataset_release}.`
          : `Written and checked against its sources with AI assistance; results compared with F1DB ${story.dataset_release}.`}</p>
      </aside>
    </div>
    <details className={styles.sources}>
      <summary>{uk ? 'Джерела тексту' : 'Sources of the text'} <span>{references.length}</span></summary>
      <ol>{references.map(source => <li key={source.url}>
        <a href={source.url} rel="noreferrer">{source.title} ↗</a><p>{source.publisher} · {uk ? 'Переглянуто' : 'Accessed'} <time dateTime={source.accessed_on}>{source.accessed_on}</time></p>
      </li>)}</ol>
    </details>
  </section>;
}
