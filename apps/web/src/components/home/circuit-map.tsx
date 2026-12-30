'use client';
import { useEffect, useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import kit from '@/components/kit/kit.module.css';
import { useOutlines } from './outlines';
import styles from './home.module.css';

export type MapCircuit = { id: string; name: string; country: string | null; lat: number; lon: number; races: number; decades: number[]; layout: string | null; text: string };
type Box = [number, number, number, number];
const views: Record<'world' | 'europe', Box> = { world: [40, 30, 1360, 520], europe: [664, 88, 244, 98] };
export function CircuitMap({ circuits, title, locale }: { circuits: MapCircuit[]; title: string; locale: 'uk' | 'en' }) {
  const uk = locale === 'uk', most = (list: MapCircuit[]) => list.reduce((a, c) => c.races > a.races ? c : a), [view, setView] = useState<'world' | 'europe'>('world'), [box, setBox] = useState<Box>(views.world), [decade, setDecade] = useState(0), [id, setId] = useState(most(circuits).id), [size, setSize] = useState({ w: 900, h: 344 });
  const map = useRef<SVGSVGElement>(null), frame = useRef(0), now = useRef<Box>(views.world), paths = useOutlines(), current = circuits.find(c => c.id === id)!, used = (c: MapCircuit, d = decade) => !d || c.decades.includes(d), decades = [...new Set(circuits.flatMap(c => c.decades))].sort((a, b) => a - b);
  const go = (to: 'world' | 'europe') => { setView(to); cancelAnimationFrame(frame.current); const from = now.current, start = performance.now(), long = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.storyMotion === 'paused' ? 1 : 650;
    const tick = (t: number) => { const p = Math.min(1, Math.max(0, (t - start) / long)), q = 1 - (1 - p) ** 3; now.current = views[to].map((v, i) => from[i] + (v - from[i]) * q) as Box; setBox(now.current); if (p < 1) frame.current = requestAnimationFrame(tick); }; frame.current = requestAnimationFrame(tick); };
  useEffect(() => { const read = () => { const r = map.current?.getBoundingClientRect(); if (r?.width) setSize({ w: r.width, h: r.height }); }; read(); if (innerWidth < 760) { setView('europe'); now.current = views.europe; setBox(views.europe); } const watch = new ResizeObserver(read); if (map.current) watch.observe(map.current); return () => { watch.disconnect(); cancelAnimationFrame(frame.current); }; }, []);
  // circles keep their size on screen whatever the zoom
  const k = Math.min(box[2] / size.w, box[3] / size.h), small = size.w < 700 ? .72 : 1;
  return <section className={styles.band} aria-labelledby="home-circuits-title" data-testid="home-circuit-map"><div>
    <div className={kit.head} style={{ marginBottom: 8 }}><h2 id="home-circuits-title">{title}</h2><div className={kit.chips} role="group" aria-label={uk ? 'Масштаб' : 'Zoom'}>{(['world', 'europe'] as const).map(v => <button key={v} type="button" aria-pressed={v === view} onClick={() => go(v)}>{v === 'world' ? (uk ? 'Увесь світ' : 'World') : (uk ? 'Європа' : 'Europe')}</button>)}</div></div>
    {decades.length > 1 && <div className={kit.chips} role="group" aria-label={uk ? 'Десятиліття' : 'Decade'}>{[0, ...decades].map(d => <button key={d} type="button" aria-pressed={d === decade} onClick={() => { setDecade(d); if (!used(current, d)) setId(most(circuits.filter(c => used(c, d))).id); }}>{d ? uk ? `${d}-ті` : `${d}s` : uk ? 'Усі роки' : 'All years'}</button>)}</div>}
    <div className={styles.mapRow}><div className={styles.map}><svg ref={map} viewBox={box.join(' ')} preserveAspectRatio="xMidYMid slice" role="img" aria-label={uk ? 'Карта трас; трасу можна вибрати і в переліку' : 'Map of the circuits; a circuit can also be chosen from the list'}>
        <use href={`/maps/${view}.svg#land`} fill="var(--land)" />
        {[...circuits].sort((a, b) => Number(a.id === id) - Number(b.id === id) || b.races - a.races).map(c => <circle key={c.id} data-on={c.id === id || undefined} data-off={!used(c) || undefined} cx={(c.lon + 180) * 4} cy={(84 - c.lat) * 4} r={(3.4 + Math.sqrt(c.races) * 1.35) * k * small} strokeWidth={1.5 * k} onClick={() => setId(c.id)}><title>{c.name}</title></circle>)}</svg></div>
      <div className={styles.place}><svg viewBox="-8 -8 516 516" aria-hidden="true">{current.layout && paths[current.layout] && <path key={current.layout} d={paths[current.layout]} fill="none" stroke="currentColor" strokeWidth="10" strokeLinejoin="round" />}</svg>
        <div aria-live="polite"><h3><Link href={`/circuits/${current.id}`}>{current.name}</Link></h3><p>{current.text}</p></div>
        <label>{uk ? 'Знайти трасу' : 'Find a circuit'}<select value={id} onChange={e => { const c = circuits.find(x => x.id === e.target.value)!; if (!used(c)) setDecade(0); setId(c.id); }}>{circuits.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div></div>
    <p className={kit.caption}>{uk ? 'Що більша точка, то більше гонок. Суходіл: Natural Earth, суспільне надбання.' : 'The larger the dot, the more races. Land: Natural Earth, public domain.'}</p></div></section>;
}
