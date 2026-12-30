import type { Biography as Text } from '@/components/editorial/driver-biography-bundle';
import { linked } from '@/components/editorial/season-history';
import { Note } from '@/components/kit';
import { TabReader } from '@/components/kit/tabs';
import styles from './driver.module.css';

/** The life of one driver: a short text reads straight on, a long one by chapters like the story of a season. Plain text and references only. */
export function Biography({ text, approved, locale, address }: { text: Text; approved: boolean; locale: 'en' | 'uk'; address: Map<string, string> }) {
  const uk = locale === 'uk', references = [...new Map(text.sections.flatMap(s => s.sources).map(s => [s.url, s])).values()];
  const chapter = (s: Text['sections'][number]) => <article id={s.id} key={s.id} className={styles.life} data-testid="biography-section"><h3>{s.title[locale]}</h3>{linked(s.body[locale], s.links[locale], address)}
    <p className={styles.cite}>{uk ? 'Джерела' : 'Sources'}:{' '}{s.sources.map((x, i) => <span key={x.url}>{i > 0 && ', '}<a href={x.url} rel="noreferrer">{x.publisher}</a></span>)}</p></article>;
  return <div data-testid="driver-biography-text" data-approved={approved}>
    {!approved && <p role="note" className={styles.cite}>{uk ? 'Попередній перегляд: текст пройшов автоматизовану перевірку, але ще не схвалений редактором.' : 'Preview: the text has passed the automated checks and is not yet approved by the editor.'}</p>}
    {text.sections.length > 3 ? <TabReader id="biography" label={uk ? 'Розділи біографії' : 'Chapters of the biography'} items={text.sections.map((s, i) => ({ key: s.id, mark: i + 1, name: s.title[locale], panel: chapter(s) }))} /> : text.sections.map(chapter)}
    <Note label={`${uk ? 'Джерела тексту' : 'Sources of the text'}: ${references.length}`}>
      <ol>{references.map(x => <li key={x.url}><a href={x.url} rel="noreferrer">{x.title}</a>, {x.publisher}. {uk ? 'Переглянуто' : 'Accessed'} <time dateTime={x.accessed_on}>{x.accessed_on}</time></li>)}</ol>
      <p data-testid="biography-verification">{uk ? `Текст написано й перевірено за джерелами за участю ШІ; результати звірено з F1DB ${text.dataset_release}.` : `Written and checked against its sources with AI assistance; results compared with F1DB ${text.dataset_release}.`}</p></Note>
  </div>;
}
