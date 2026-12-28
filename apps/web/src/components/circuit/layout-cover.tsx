'use client';
import { useState, type ReactNode } from 'react';
import styles from '../editorial/circuit-corner-map.module.css';

export type CoverLayout = { id: string; km: string; turns: number; first: number | null; last: number | null; d: string | null; text: string | null };
/** The cover of a circuit whose corners are not described yet: every recorded layout, one at a time. */
export function LayoutCover({ layouts, locale, intro, credit, name }: { layouts: CoverLayout[]; locale: 'uk' | 'en'; intro: ReactNode; credit: ReactNode; name: string }) {
  const uk = locale === 'uk', [id, setId] = useState(layouts[0]?.id), layout = layouts.find(l => l.id === id), years = (l: CoverLayout) => l.first === null ? l.id : l.first === l.last ? `${l.first}` : `${l.first}–${l.last}`;
  return <div className={styles.section} data-testid="circuit-layout-cover"><div className={styles.explorer}>
    <div className={styles.head}>{intro}
      {layouts.length > 1 && <div className={styles.layouts} role="group" aria-label={uk ? 'Конфігурація траси' : 'Circuit layout'}>{layouts.map(l => <button type="button" key={l.id} aria-pressed={l.id === id} onClick={() => setId(l.id)}>{years(l)}</button>)}</div>}
      {layout && <p className={styles.length} aria-live="polite"><b>{layout.km} {uk ? 'км' : 'km'}</b> {years(layout)}, {uk ? `поворотів: ${layout.turns}` : `${layout.turns} turns`}</p>}</div>
    {layout?.d && <figure className={styles.figure}><div className={styles.map}><svg viewBox="-8 -8 516 516" role="img" aria-label={`${uk ? 'Контур траси' : 'Circuit outline'}: ${name}, ${years(layout)}`} data-outline={layout.id}><path d={layout.d} /></svg></div><figcaption>{credit}</figcaption></figure>}
    {layout?.text && <div className={styles.side}><div className={styles.panel}><p className={styles.number}>{uk ? 'Конфігурація' : 'Layout'} {years(layout)}</p><p className={styles.prose}>{layout.text}</p></div></div>}
  </div></div>;
}
