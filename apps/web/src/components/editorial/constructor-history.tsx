import { Link } from '@/i18n/navigation';
import { SectionHeading } from './primitives';
import type { ConstructorHistory as History } from './constructor-encyclopedia';
import styles from './constructor-history.module.css';

/** Server-rendered prose and references; no HTML or Markdown execution. */
export function ConstructorHistory({ article, locale, links }: {
  article: History; locale: 'en' | 'uk'; links: { href: string; label: string }[];
}) {
  const uk=locale==='uk';
  const references=[...new Map(article.sections.flatMap(s=>s.sources).map(s=>[s.url,s])).values()];
  return <section id="constructor-history" className={styles.history} data-testid="constructor-history" data-constructor-id={article.constructor_id}>
    <SectionHeading id="constructor-history-title" kicker={uk?'ЕНЦИКЛОПЕДІЯ / КОНСТРУКТОРИ':'ENCYCLOPEDIA / CONSTRUCTORS'}
      title={uk?'Історія за назвою':'The history behind the name'} />
    <div className={styles.layout}>
      <div className={styles.chapters}>
        {article.sections.map((section,index)=><article id={section.id} key={section.id} className={styles.chapter} data-testid="constructor-history-section">
          <header><span className={styles.number} aria-hidden="true">{String(index+1).padStart(2,'0')}</span><h3>{section.title[locale]}</h3></header>
          {section.body[locale].split(/\n\n+/).map((paragraph,i)=><p key={i}>{paragraph}</p>)}
          <p className={styles.citations}>{uk?'Джерела розділу':'Chapter sources'}:{' '}{section.sources.map((source,i)=><span key={source.url}>
            {i>0?' · ':''}<a href={source.url} rel="noreferrer">{source.publisher} ↗</a>
          </span>)}</p>
        </article>)}
      </div>
      <aside className={styles.aside} aria-label={uk?'Контекст і джерела':'Context and sources'}>
        <p className={styles.label}>{uk?'У ЦІЙ ІСТОРІЇ':'IN THIS HISTORY'}</p>
        <nav aria-label={uk?'Розділи історії':'History chapters'}><ol>{article.sections.map(section=><li key={section.id}><a href={`#${section.id}`}>{section.title[locale]}</a></li>)}</ol></nav>
        {links.length>0 && <><p className={styles.label}>{uk?'ДОСЛІДІТЬ АРХІВ':'EXPLORE THE ARCHIVE'}</p><ul className={styles.connections}>{links.map(link=><li key={link.href}><Link href={link.href}>{link.label} ↗</Link></li>)}</ul></>}
        <p className={styles.disclosure} data-testid="constructor-verification">{uk
          ? 'Перевірка за участю ШІ та зіставлення з F1DB v2026.17.0. Назви конструкторів не означають юридичної спадкоємності. Розбіжності джерел і прогалини позначено в тексті.'
          : 'AI-assisted source checks and comparison with F1DB v2026.17.0. Constructor labels do not establish legal succession. Source differences and missing information are identified in the text.'}</p>
      </aside>
    </div>
    <details id="constructor-history-sources" className={styles.sources}>
      <summary>{uk?'Джерела та походження тексту':'Sources and provenance'} <span>{references.length}</span></summary>
      <ol>{references.map(source=><li key={source.url}>
        <a href={source.url} rel="noreferrer">{source.title} ↗</a><p>{source.publisher} · {uk?'Переглянуто':'Accessed'} <time dateTime={source.accessed_on}>{source.accessed_on}</time></p>
        <p>{source.locator}</p>
      </li>)}</ol>
      <p>{uk?'Статистика, протоколи та зв’язки з пілотами нижче походять із закріпленого архіву F1DB. Останній зафіксований сезон не є доказом дати закриття організації.':'Statistics, results and driver associations below come from the pinned F1DB archive. A last recorded season is not evidence of an organization’s closure date.'}</p>
    </details>
  </section>;
}
