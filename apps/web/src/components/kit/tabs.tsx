'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './kit.module.css';

export type Tab = { key: string; mark: ReactNode; name: ReactNode; panel: ReactNode };
/** All panels are rendered on the server, so every text stays in the page for readers without scripts and for search. */
export function TabReader({ items, label, initial = 0, onPick, id, variant = 'list' }: { items: readonly Tab[]; label: string; initial?: number; onPick?: (index: number) => void; id: string; variant?: 'list' | 'wide' }) {
  const [current, setCurrent] = useState(initial), [ready, setReady] = useState(false), row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // a link to a chapter opens the tab that holds it
    const open = () => { const target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1))), panel = target && target.closest<HTMLElement>(`[id^="${id}-panel-"]`); if (panel) { setCurrent(Number(panel.id.slice(`${id}-panel-`.length))); requestAnimationFrame(() => target.scrollIntoView()); } };
    setReady(true); open(); addEventListener('hashchange', open); return () => removeEventListener('hashchange', open);
  }, [id]);
  useEffect(() => {
    const box = row.current, tab = box?.children[current] as HTMLElement | undefined;
    if (box && tab && box.scrollWidth > box.clientWidth + 4) box.scrollTo({ left: tab.offsetLeft - box.offsetLeft - 16 });
  }, [current]);
  const pick = (index: number, focus = false) => { setCurrent(index); onPick?.(index); if (focus) (row.current?.children[index] as HTMLElement | undefined)?.focus(); };
  return <div className={`${styles.reader} ${variant === 'wide' ? styles.readerWide : ''}`} data-ready={ready || undefined}>
    <div ref={row} role="tablist" aria-label={label} className={styles.tabs}>{items.map((item, i) => <button key={item.key} type="button" role="tab" id={`${id}-tab-${i}`} aria-controls={`${id}-panel-${i}`} aria-selected={i === current} tabIndex={i === current ? 0 : -1}
      onClick={() => pick(i)} onKeyDown={event => { const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]; const to = step ? (i + step + items.length) % items.length : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : -1; if (to >= 0) { event.preventDefault(); pick(to, true); } }}><b>{item.mark}</b><span>{item.name}</span></button>)}</div>
    <div>{items.map((item, i) => <div key={item.key} role="tabpanel" id={`${id}-panel-${i}`} aria-labelledby={`${id}-tab-${i}`} className={styles.panel} data-off={i !== current || undefined}>{item.panel}</div>)}</div>
  </div>;
}
