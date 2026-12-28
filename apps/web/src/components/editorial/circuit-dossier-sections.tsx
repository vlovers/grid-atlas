import { isCircuitEditionApproved } from './circuit-release.ts';
import { circuitDossiers, type DossierSource } from './circuit-dossiers/index.ts';
import styles from './circuit-history-stories.module.css';

type Locale = 'en' | 'uk';
const ORDER = ['origins', 'formula1_history', 'defining_moment', 'legacy_present_day', 'historical_fact'];
export const hasPublishedCircuitDossier = (circuitId: string) => isCircuitEditionApproved(circuitId) &&
  Boolean(circuitDossiers[circuitId]?.sections.length || circuitDossiers[circuitId]?.layout_timeline.length);
/** The dossier only when its automated edition is approved and has text; the same boundary for every caller. */
export const circuitDossier = (circuitId: string) => hasPublishedCircuitDossier(circuitId) ? circuitDossiers[circuitId] : undefined;
const kindLabel: Record<string, { en: string; uk: string }> = {
  origins: { en: 'Origins', uk: 'Витоки' }, formula1_history: { en: 'In Formula 1', uk: 'У Формулі 1' },
  defining_moment: { en: 'Defining moment', uk: 'Визначальна подія' }, legacy_present_day: { en: 'Today', uk: 'Сьогодні' },
  historical_fact: { en: 'Historical facts', uk: 'Історичні факти' },
};

function Sources({ sources, locale }: { sources: DossierSource[]; locale: Locale }) {
  const safe = sources.filter(source => source.url.startsWith('https://'));
  if (!safe.length) return null;
  return <p>{safe.map((source, index) => <span key={source.url}>{index ? ' · ' : ''}<a href={source.url} target="_blank" rel="noopener noreferrer">{locale === 'uk' ? 'Джерело' : 'Source'} · {source.publisher} ↗</a></span>)}</p>;
}

/** Sourced EN/UK dossier text for an automated edition: origins, F1 history, defining moments, layout changes. */
export function CircuitDossierSections({ circuitId, locale }: { circuitId: string; locale: Locale }) {
  // Dossier text is public only for a digest-bound automated edition.
  const dossier = isCircuitEditionApproved(circuitId) ? circuitDossiers[circuitId] : undefined;
  if (!dossier) return null;
  const sections = [...dossier.sections].filter(section => section.text[locale]?.trim())
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.year ?? 0) - (b.year ?? 0));
  const layouts = dossier.layout_timeline.filter(entry => entry.change[locale]?.trim());
  if (!sections.length && !layouts.length) return null;
  return <div data-testid="circuit-dossier-sections" style={{ overflowWrap: 'anywhere' }}>
    {sections.map(section => <article key={section.id} data-dossier-kind={section.kind}>
      <h3>{section.title[locale]}</h3>
      <p><small>{kindLabel[section.kind]?.[locale] ?? section.kind}{section.year ? ` · ${section.year}` : ''}</small></p>
      <p>{section.text[locale]}</p><Sources sources={section.sources} locale={locale} />
    </article>)}
    {layouts.length > 0 && <div className={styles.timeline}><h3>{locale === 'uk' ? 'Зміни конфігурацій' : 'Layout changes'}</h3>
      <ol style={{ paddingInlineStart: '1.25rem' }}>{layouts.map(entry => <li key={entry.layout_id}><strong>{entry.seasons}{entry.length_km ? ` · ${entry.length_km} km` : ''}{entry.turns ? ` · ${entry.turns} ${locale === 'uk' ? 'пов.' : 'turns'}` : ''}</strong>
        <p>{entry.change[locale]}</p><Sources sources={entry.sources} locale={locale} /></li>)}</ol></div>}
  </div>;
}
