'use client';
import { useEffect, useRef, useState } from 'react';
import styles from './kit.module.css';

/** Links to the parts of a long page; it stays on top and marks the part being read. */
export function SectionNav({ label, items }: { label: string; items: readonly { id: string; label: string }[] }) {
  const [current, setCurrent] = useState(items[0]?.id), row = useRef<HTMLElement>(null);
  useEffect(() => {
    const read = () => { let found = items[0]?.id; for (const item of items) { const part = document.getElementById(item.id); if (part && part.getBoundingClientRect().top < 170) found = item.id; } setCurrent(found); };
    read(); addEventListener('scroll', read, { passive: true }); return () => removeEventListener('scroll', read);
  }, [items]);
  useEffect(() => { const box = row.current, link = box?.querySelector<HTMLElement>('[data-on]'); if (box && link && box.scrollWidth > box.clientWidth) box.scrollTo({ left: link.offsetLeft - box.offsetLeft - 20 }); }, [current]);
  return <div className={styles.subnav}><nav ref={row} aria-label={label} data-testid="profile-section-nav">{items.map(item => <a key={item.id} href={`#${item.id}`} data-on={item.id === current || undefined}>{item.label}</a>)}</nav></div>;
}
