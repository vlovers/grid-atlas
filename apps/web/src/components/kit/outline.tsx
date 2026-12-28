import paths from '../circuit-outline-paths.json';
import { CIRCUIT_ARTWORK } from '../circuit-layout-registry';
import { CircuitOutlineCredit } from '../circuit-outline-credit';

/** The drawn line of a layout, only when the rights registry lets the file through. */
export const outlinePath = (layout: string | null | undefined): string | null =>
  layout && CIRCUIT_ARTWORK.has(layout) ? (paths as Record<string, string>)[layout] ?? null : null;

/** Inline, so the line takes the text colour of either theme. Without a label it is decoration next to a named place. */
export function Outline({ layout, label, width = 9, className }: { layout: string | null | undefined; label?: string; width?: number; className?: string }) {
  const d = outlinePath(layout);
  return d && <svg viewBox="-8 -8 516 516" className={className} data-outline={layout} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
    <path d={d} fill="none" stroke="currentColor" strokeWidth={width} strokeLinejoin="round" /></svg>;
}

/** One credit for a group of outlines links the file of the first shown layout and the whole author's repository. */
export function OutlineCredit({ layouts, locale, annotated }: { layouts: readonly (string | null | undefined)[]; locale: 'uk' | 'en'; annotated?: boolean }) {
  const first = layouts.map(id => id ? CIRCUIT_ARTWORK.get(id) : undefined).find(Boolean);
  return first ? <CircuitOutlineCredit source={first.source_url} locale={locale} annotated={annotated} /> : null;
}
