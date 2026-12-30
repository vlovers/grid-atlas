'use client';
import { useEffect, useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import kit from '@/components/kit/kit.module.css';
import styles from './driver.module.css';

export type Start = { race: string; year: number; round: number; date: string | null; name: string; place: string; team: string; position: number | null; text: string; reason: string | null; pole: boolean; fastest: boolean; layout: string | null };
/** One mark for every start. Win, podium, any other place, and a ring when there was no classified finish. */
export function CareerChart({ starts, paths, locale, initialYear }: { starts: Start[]; paths: Record<string, string>; locale: 'uk' | 'en'; initialYear: number }) {
  const uk = locale === 'uk', years = [...new Set(starts.map(s => s.year))], [year, setYear] = useState(0), [at, setAt] = useState(Math.max(0, starts.findIndex(s => s.position === 1))), [width, setWidth] = useState(1100), box = useRef<HTMLDivElement>(null), chips = useRef<HTMLDivElement>(null);
  useEffect(() => { const read = () => setWidth(box.current?.clientWidth || 1100); read(); const watch = new ResizeObserver(read); if (box.current) watch.observe(box.current); return () => watch.disconnect(); }, []);
  // a phone shows one season at a time: a whole career would be a row of dots too fine to touch
  useEffect(() => { if (innerWidth < 700 && starts.length > 40) { setYear(initialYear); setAt(Math.max(0, starts.findIndex(s => s.year === initialYear && (s.position === 1 || !starts.some(x => x.year === initialYear && x.position === 1))))); } }, [starts, initialYear]);
  useEffect(() => { const row = chips.current, on = row?.querySelector<HTMLElement>('[aria-pressed=true]'); if (row && on && row.scrollWidth > row.clientWidth + 4) row.scrollLeft = on.offsetLeft - row.offsetLeft - 40; }, [year]);
  const list = starts.map((s, i) => ({ ...s, i })).filter(s => !year || s.year === year), narrow = width < 600, H = narrow ? 230 : 330, left = 34, low = H - 66, lane = H - 46, step = (width - left) / list.length, X = (k: number) => left + step * (k + .5), worst = Math.max(10, ...starts.map(s => s.position ?? 0)), Y = (p: number) => 14 + (p - 1) / (worst - 1) * (low - 14), r = Math.min(year || list.length < 40 ? 10 : 7, Math.max(1.9, step * (year ? .3 : .5)));
  const choose = (y: number) => { setYear(y); const own = starts.map((s, i) => ({ s, i })).filter(x => !y || x.s.year === y); if (!own.some(x => x.i === at)) setAt((own.find(x => x.s.position === 1) ?? own[0]).i); };
  const s = starts[at], day = s.date && new Intl.DateTimeFormat(uk ? 'uk' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${s.date}T00:00:00Z`)).replace(/\s*р\.$/, ''), spot = Math.max(0, list.findIndex(x => x.i === at)), every = Math.ceil((narrow ? 26 : 74) / step);
  const verdict = s.position === 1 ? (uk ? 'Перемога' : 'Win') : s.position ? (uk ? `${s.position}-те місце` : `Finished P${s.position}`) : `${uk ? 'Без класифікованого фінішу' : 'No classified finish'} (${s.text})`, extra = [s.reason, s.pole && (uk ? 'старт із поулу' : 'started from pole'), s.fastest && (uk ? 'найшвидше коло' : 'fastest lap')].filter(Boolean);
  return <div data-testid="driver-career-chart">
    {years.length > 1 && <div ref={chips} className={kit.chips} role="group" aria-label={uk ? 'Сезон' : 'Season'}><button type="button" aria-pressed={!year} onClick={() => choose(0)}>{uk ? 'Уся кар’єра' : 'Whole career'}</button>{years.map(y => <button type="button" key={y} aria-pressed={y === year} onClick={() => choose(y)}>{y}</button>)}</div>}
    <div ref={box} className={styles.chart}><svg viewBox={`0 0 ${width} ${H}`} height={H} aria-hidden="true">
      {[1, 5, 10, 15, 20, 25, 30].filter(p => p <= worst).map(p => <text key={p} x="0" y={Y(p) + 5}>{p}</text>)}
      {list.map((x, k) => { const on = x.i === at, y = x.position ? Y(x.position) : lane; return <g key={x.i}>
        {x.position === 1 ? <rect x={X(k) - Math.max(1, r * .55)} y={Y(1)} width={Math.max(2, r * 1.1)} height={low - Y(1)} fill="var(--accent-ink)" opacity={on ? 1 : .32} /> : on && <rect x={X(k) - 1} y={Y(1)} width="2" height={low - Y(1) + 14} fill="var(--mark)" />}
        {x.position ? <circle cx={X(k)} cy={y} r={on ? r + 3 : r} fill={x.position === 1 ? 'var(--accent-ink)' : x.position < 4 ? 'var(--ink)' : 'var(--mark)'} /> : <circle cx={X(k)} cy={y} r={(on ? r + 3 : r) - .6} fill="none" stroke={on ? 'var(--ink)' : 'var(--mark)'} strokeWidth={r < 3 ? 1.2 : 2} />}
        {year ? (k % every === 0 || on) && <text data-on={on || undefined} x={X(k)} y={H - 6} textAnchor="middle">{narrow ? x.round : x.place.length * 8 > step * every ? `${x.place.slice(0, Math.max(3, Math.floor(step * every / 9) - 1))}.` : x.place}</text>
          : (!k || list[k - 1].year !== x.year) && (list.filter(z => z.year === x.year).length * step > 34 || years.length < 6 || x.year % (narrow ? 5 : 2) === 0) && <text data-on x={Math.min(X(k) - step / 2, width - 34)} y={H - 6}>{x.year}</text>}</g>; })}</svg>
      <input type="range" min={0} max={list.length - 1} value={spot} onChange={e => setAt(list[Number(e.target.value)].i)} onPointerMove={e => { if (e.pointerType !== 'mouse') return; const b = e.currentTarget.getBoundingClientRect(), k = Math.min(list.length - 1, Math.max(0, Math.floor((e.clientX - b.left - left) / (b.width - left) * list.length))); if (list[k].i !== at) setAt(list[k].i); }}
        aria-label={uk ? 'Старт кар’єри' : 'Start of the career'} aria-valuetext={`${s.name}. ${verdict}`} /></div>
    <p className={kit.legend}><span><i data-dot style={{ background: 'var(--accent-ink)' }} />{uk ? 'перемога' : 'win'}</span><span><i data-dot style={{ background: 'var(--ink)' }} />{uk ? 'подіум' : 'podium'}</span><span><i data-dot style={{ background: 'var(--mark)' }} />{uk ? 'інше місце' : 'other place'}</span><span><i data-dot style={{ background: 'none', border: '2px solid var(--mark)' }} />{uk ? 'без класифікованого фінішу' : 'no classified finish'}</span></p>
    <div className={styles.pick} aria-live="polite"><b data-win={s.position === 1 || undefined}>{s.position ?? '–'}</b><div><p className={kit.quiet}>{[day, s.team].filter(Boolean).join(', ')}</p><h3><Link href={`/races/${s.race}`}>{s.name}</Link></h3><p>{[verdict, ...extra].join(', ')}.</p></div>
      {s.layout && paths[s.layout] && <svg viewBox="-8 -8 516 516" aria-hidden="true" data-outline={s.layout}><path d={paths[s.layout]} fill="none" stroke="currentColor" strokeWidth="12" strokeLinejoin="round" /></svg>}</div>
  </div>;
}

export type Mate = { id: string; name: string; races: number; years: string; own: [number, number, number]; other: [number, number, number] };
export function Teammates({ name, mates, locale }: { name: string; mates: Mate[]; locale: 'uk' | 'en' }) {
  const uk = locale === 'uk', [id, setId] = useState(mates[0].id), mate = mates.find(m => m.id === id) ?? mates[0], rows = uk ? ['перемоги', 'поули', 'подіуми'] : ['wins', 'poles', 'podiums'];
  return <div data-testid="driver-teammates">{mates.length > 1 && <div className={kit.chips} role="group" aria-label={uk ? 'Напарник' : 'Teammate'}>{mates.map(m => <button type="button" key={m.id} aria-pressed={m.id === mate.id} onClick={() => setId(m.id)}>{m.name}</button>)}</div>}
    <p className={styles.duelNote} aria-live="polite">{name} {uk ? 'і' : 'and'} <Link className={kit.link} href={`/drivers/${mate.id}`}>{mate.name}</Link>: {uk ? 'спільних гонок в одній команді' : 'races together in one team'} – {mate.races} ({mate.years}). {uk ? `Червоне – ${name}.` : `Red is ${name}.`}</p>
    <div className={styles.duel}>{rows.map((label, i) => <div key={label}><p><b data-own>{mate.own[i]}</b><span>{label}</span><b>{mate.other[i]}</b></p><div aria-hidden="true" data-empty={!mate.own[i] && !mate.other[i] || undefined}><i style={{ flex: mate.own[i] }} /><i style={{ flex: mate.other[i] }} /></div></div>)}</div></div>;
}
