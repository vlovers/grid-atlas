'use client';

import { useEffect, useRef, useState } from 'react';
import tools from '@/components/kit/tools.module.css';
import styles from './time-machine.module.css';

export default function TimeMachineYearForm({ locale, kind, id, fromYear, toYear, years, labels }: {
  locale: string; kind: 'driver' | 'constructor'; id: string; fromYear: string; toYear: string;
  years: number[];
  labels: { earlier: string; later: string; compare: string };
}) {
  const [from, setFrom] = useState(fromYear), [to, setTo] = useState(toYear), a = Number(from), b = Number(to), dense = years.length > 24, strip = useRef<HTMLDivElement>(null);
  useEffect(() => { const box = strip.current, on = box?.querySelector<HTMLElement>('[data-end]'); if (box && on && box.scrollWidth > box.clientWidth + 4) box.scrollLeft = on.offsetLeft - box.offsetLeft - 40; }, []);
  /** A press moves the nearer end of the period; the later year never passes the earlier one. */
  const pick = (year: number) => { if (year < a || (year < b && year - a <= b - year)) setFrom(String(year)); else setTo(String(year)); };
  return <form className={styles.years} action={`/${locale}/time-machine`} method="get">
    {years.length > 1 && <div ref={strip} className={styles.strip} role="group" aria-label={locale === 'uk' ? 'Сезони в архіві' : 'Seasons in the archive'} data-dense={dense || undefined} style={{ '--col': dense ? '18px' : '44px' } as React.CSSProperties}>
      {years.map(year => <button key={year} type="button" onClick={() => pick(year)} aria-pressed={year === a || year === b} data-in={(year > a && year < b) || undefined} data-end={year === a || year === b || undefined} data-label={year % 10 === 0 || undefined} aria-label={String(year)}><i aria-hidden="true" /><span aria-hidden="true">{year}</span></button>)}
    </div>}
    <div className={styles.yearForm}>
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
      <label htmlFor="tm-earlier-season">{labels.earlier}
        <input id="tm-earlier-season" name="from" type="number" min="1950" max="2200" step="1" list="tm-recorded-years" required value={from} onChange={event => setFrom(event.target.value)} /></label>
      <label htmlFor="tm-later-season">{labels.later}
        <input id="tm-later-season" name="to" type="number" min="1950" max="2200" step="1" list="tm-recorded-years" required value={to} onChange={event => setTo(event.target.value)} /></label>
      <datalist id="tm-recorded-years">{years.map(year => <option key={year} value={year} />)}</datalist>
      <button className={tools.go} type="submit">{labels.compare}</button>
    </div>
  </form>;
}
