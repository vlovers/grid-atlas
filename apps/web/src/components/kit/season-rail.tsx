'use client';
import { useEffect, useRef } from 'react';
import tools from './tools.module.css';

/** Every recorded season as a column. The height is the number of results, so the chart is also the way to a season. On a phone it opens at the current year. */
export function SeasonRail({ label, years, current }: { label: string; years: readonly { year: number; count: number; text: string; href: string }[]; current?: number }) {
  const most = Math.max(1, ...years.map(y => y.count)), dense = years.length > 24, row = useRef<HTMLElement>(null);
  useEffect(() => { const box = row.current, on = box?.querySelector<HTMLElement>('[aria-current]'); if (box && on && box.scrollWidth > box.clientWidth + 4) box.scrollLeft = on.offsetLeft - box.offsetLeft - box.clientWidth / 2; }, [current]);
  return <nav ref={row} className={tools.rail} aria-label={label} data-dense={dense || undefined} style={{ '--col': dense ? '17px' : '44px' } as React.CSSProperties}>
    {years.map(y => <a key={y.year} href={y.href} aria-current={y.year === current ? 'page' : undefined} data-label={y.year % 5 === 0 || undefined} title={y.text}><i aria-hidden="true" style={{ '--h': y.count / most } as React.CSSProperties} /><span>{y.year}</span></a>)}
  </nav>;
}
