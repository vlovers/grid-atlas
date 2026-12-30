'use client';
import { useEffect, useRef, useState } from 'react';
import { TabReader, type Tab } from '@/components/kit/tabs';
import styles from './team.module.css';

export type TeamSeason = { year: number; wins: number; races: number; title: boolean };
/** Wins by season above the history. A chapter lights up exactly the seasons its text names: no era is drawn that the source text does not state. */
export function TeamStory({ seasons, chapters, years, locale, initial }: { seasons: TeamSeason[]; chapters: Tab[]; years: number[][]; locale: 'uk' | 'en'; initial: number }) {
  const uk = locale === 'uk', [at, setAt] = useState(initial), [width, setWidth] = useState(1100), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const read = () => setWidth(box.current?.clientWidth || 1100); read(); const watch = new ResizeObserver(read); if (box.current) watch.observe(box.current); return () => watch.disconnect(); }, []);
  const first = seasons[0].year, count = seasons.at(-1)!.year - first + 1, most = Math.max(1, ...seasons.map(s => s.wins)), H = width < 600 ? 140 : 210, base = H - 24, step = width / count, lit = new Set(years[at] ?? []), any = seasons.some(s => lit.has(s.year)), every = Math.max(1, Math.ceil(46 / step));
  const ticks = Array.from({ length: count }, (_, i) => first + i).filter(y => count > 25 ? y % 10 === 0 && (y - first) * step < width - 30 : (y - first) % every === 0);
  const reader = <TabReader id="team-history" label={uk ? 'Розділи історії' : 'History chapters'} items={chapters} initial={initial} onPick={setAt} />;
  if (!seasons.some(s => s.wins)) return reader;
  return <><div ref={box} className={styles.chart}><svg viewBox={`0 0 ${width} ${H}`} height={H} role="img" aria-label={`${uk ? 'Перемоги за сезонами' : 'Wins by season'}: ${seasons.filter(s => s.wins).map(s => `${s.year} – ${s.wins}`).join(', ')}`}>
    {seasons.map(s => { const h = Math.max(1.5, s.wins / most * (base - 4)); return <rect key={s.year} x={(s.year - first) * step} y={base - h} width={Math.min(step * .74, 46)} height={h} fill={s.title ? 'var(--accent-ink)' : 'var(--ink)'} opacity={!any || lit.has(s.year) ? 1 : .28}><title>{`${s.year}: ${s.wins}`}</title></rect>; })}
    {ticks.map(y => <text key={y} x={(y - first) * step} y={H - 5}>{y}</text>)}</svg></div>
    <p className={styles.legend}>{seasons.some(s => s.title) && <span><i style={{ background: 'var(--accent-ink)' }} />{uk ? 'Кубок конструкторів' : 'Constructors’ title'}</span>}<span><i style={{ background: 'var(--ink)' }} />{uk ? 'перемоги в сезоні' : 'wins in the season'}</span><span>{uk ? 'Яскраві роки – ті, що згадано в розділі' : 'Bright years are the ones the chapter names'}</span></p>
    {reader}</>;
}

export function WinShare({ drivers, locale }: { drivers: { id: string; name: string; wins: number; years: string }[]; locale: 'uk' | 'en' }) {
  const [at, setAt] = useState(0), d = drivers[at];
  return <><p className={styles.share} aria-live="polite">{d.name}: {d.wins}, {d.years}</p><div className={styles.strip} role="group" aria-label={locale === 'uk' ? 'Перемоги за пілотами' : 'Wins by driver'}>{drivers.map((x, i) => <button key={x.id} type="button" aria-pressed={i === at} aria-label={`${x.name}: ${x.wins}`} style={{ flex: x.wins }} onClick={() => setAt(i)} onFocus={() => setAt(i)} onPointerEnter={() => setAt(i)} />)}</div></>;
}
