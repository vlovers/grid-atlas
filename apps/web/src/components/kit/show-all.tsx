'use client';

import { useId, useState, type ReactNode } from 'react';
import styles from './kit.module.css';

/** Shows the first rows or pictures of a long list. The rest is already in the page: search engines and readers without scripts get all of it. */
export function ShowAll({ total, limit, phone = limit, more, less, children }: { total: number; /** 100 means: everything on a wide screen */ limit: 4 | 8 | 12 | 100; phone?: 4 | 8 | 12 | 24 | 100; more: string; less: string; children: ReactNode }) {
  const [open, setOpen] = useState(false), id = useId();
  if (total <= phone) return <>{children}</>;
  return <div className={styles.showAll} data-limit={open ? undefined : limit} data-phone={open ? undefined : phone} data-only-phone={total <= limit || undefined}>
    <div id={id}>{children}</div>
    <button type="button" aria-expanded={open} aria-controls={id} onClick={event => { const button = event.currentTarget; setOpen(!open); if (open) requestAnimationFrame(() => button.scrollIntoView({ block: 'center' })); }}>{open ? less : more}</button>
    <noscript><style>{`.${styles.showAll} tr, .${styles.showAll} [data-items] > * { display: revert !important } .${styles.showAll} > button { display: none !important }`}</style></noscript>
  </div>;
}
