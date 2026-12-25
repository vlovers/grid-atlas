import { Link } from '@/i18n/navigation';
import { SectionHeading } from './primitives';
import type { SeasonHistory as History } from './season-encyclopedia';
import styles from './constructor-history.module.css';

/** The story of one season; plain text and references, no HTML or Markdown execution. */
export function SeasonHistory({ article, locale, links, next }: {
  article: History; locale: 'en' | 'uk'; links: { href: string; label: string }[]; next: { href: string; label: string }[];
}) {
  const uk = locale === 'uk';
  const references = [...new Map(article.sections.flatMap(s => s.sources).map(s => [s.url, s])).values()];
  return <section id="season-history" className={styles.history} data-testid="season-history" data-season={article.season}>
    <SectionHeading id="season-history-title" kicker={uk ? 'ІСТОРІЯ СЕЗОНУ' : 'THE STORY OF THE SEASON'} title={uk ? `Яким був ${article.season} рік` : `What ${article.season} was about`} />
    <div className={styles.layout}>
      <div className={styles.chapters}>
        {article.sections.map((section, index) => <article id={section.id} key={section.id} className={styles.chapter} data-testid="season-history-section">
          <header><span className={styles.number} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span><h3>{section.title[locale]}</h3></header>
          {section.body[locale].split(/\n\n+/).map((paragraph, i) => <p key={i}>{paragraph}</p>)}
          <p className={styles.citations}>{uk ? 'Джерела розділу' : 'Chapter sources'}:{' '}{section.sources.map((source, i) => <span key={source.url}>
            {i > 0 ? ' · ' : ''}<a href={source.url} rel="noreferrer">{source.publisher} ↗</a>
          </span>)}</p>
        </article>)}
      </div>
      <aside className={styles.aside} aria-label={uk ? 'Контекст і джерела' : 'Context and sources'}>
        <p className={styles.label}>{uk ? 'У ЦІЙ ІСТОРІЇ' : 'IN THIS STORY'}</p>
        <nav aria-label={uk ? 'Розділи історії' : 'Story chapters'}><ol>{article.sections.map(section => <li key={section.id}><a href={`#${section.id}`}>{section.title[locale]}</a></li>)}</ol></nav>
        {[{ label: uk ? 'ДІЙОВІ ОСОБИ' : 'THE PROTAGONISTS', items: links }, { label: uk ? 'ЧИТАЙТЕ ДАЛІ' : 'READ NEXT', items: next }].filter(g => g.items.length).map(group => <div key={group.label}>
          <p className={styles.label}>{group.label}</p><ul className={styles.connections}>{group.items.map(link => <li key={link.href}><Link href={link.href}>{link.label} ↗</Link></li>)}</ul></div>)}
        <p className={styles.disclosure} data-testid="season-verification">{uk
          ? `Текст написано й перевірено за джерелами за участю ШІ; результати звірено з F1DB ${article.dataset_release}.`
          : `Written and checked against its sources with AI assistance; results compared with F1DB ${article.dataset_release}.`}</p>
      </aside>
    </div>
    <details id="season-history-sources" className={styles.sources}>
      <summary>{uk ? 'Джерела тексту' : 'Sources of the text'} <span>{references.length}</span></summary>
      <ol>{references.map(source => <li key={source.url}>
        <a href={source.url} rel="noreferrer">{source.title} ↗</a><p>{source.publisher} · {uk ? 'Переглянуто' : 'Accessed'} <time dateTime={source.accessed_on}>{source.accessed_on}</time></p>
      </li>)}</ol>
    </details>
  </section>;
}
