'use client';
import { useEffect, useRef, useState } from 'react';
import styles from './season.module.css';

export type FightDriver = { id: string; name: string; short: string; /** running total after each round */ total: number[] };
export type FightRound = { round: number; name: string; code: string; winner: string; path: string | null };
const colours = ['var(--accent-ink)', 'var(--ink)', 'var(--mark)'];

export function TitleFight({ drivers, rounds, locale, start }: { drivers: FightDriver[]; rounds: FightRound[]; locale: 'uk' | 'en'; start: number }) {
  const uk = locale === 'uk', [at, setAt] = useState(start), [width, setWidth] = useState(620), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const read = () => setWidth(box.current?.clientWidth || 620); read(); const watch = new ResizeObserver(read); if (box.current) watch.observe(box.current); return () => watch.disconnect(); }, []);
  const small = width < 520, H = small ? 250 : 440, left = 40, base = H - 28, most = Math.max(1, ...drivers.map(d => d.total.at(-1) ?? 0)), step = most > 200 ? 100 : most > 80 ? 50 : most > 30 ? 20 : 10;
  const X = (i: number) => left + (rounds.length < 2 ? 0 : i * (width - left - 10) / (rounds.length - 1)), Y = (v: number) => base - v / most * (base - 12), num = (v: number) => String(Math.round(v * 100) / 100).replace('.', uk ? ',' : '.');
  const order = drivers.map((_, i) => i).sort((a, b) => drivers[b].total[at] - drivers[a].total[at] || a - b), round = rounds[at], every = Math.ceil(rounds.length / (small ? 5 : 10));
  return <div className={styles.fight} data-testid="title-fight">
    <div>
      <div className={styles.round} aria-live="polite"><div><p>{uk ? 'Етап' : 'Round'} {round.round} {uk ? 'із' : 'of'} {rounds.length}</p><h3>{round.name}</h3><p className={styles.won}>{round.winner ? `${uk ? 'Перемога' : 'Winner'}: ${round.winner}` : (uk ? 'Результатів ще немає' : 'No results yet')}</p></div>
        {round.path && <svg viewBox="-8 -8 516 516" aria-hidden="true"><path d={round.path} fill="none" stroke="currentColor" strokeWidth="13" strokeLinejoin="round" /></svg>}</div>
      <ol className={styles.rank} style={{ '--rows': Math.min(8, drivers.length) } as React.CSSProperties}>{drivers.map((d, i) => { const p = order.indexOf(i); return <li key={d.id} style={{ '--p': p } as React.CSSProperties} hidden={p > 7} data-first={p === 0 || undefined}><span>{p + 1}</span><span>{d.short}</span><i style={{ width: `${d.total[at] / most * 100}%` }} /><b>{num(d.total[at])}</b></li>; })}</ol>
    </div>
    <div ref={box} className={styles.plot}>
      <svg viewBox={`0 0 ${width} ${H}`} height={H} aria-hidden="true">
        {Array.from({ length: Math.floor(most / step) + 1 }, (_, i) => i * step).map(v => <g key={v}><rect x={left} y={Y(v)} width={width - left} height="1" fill="var(--line)" /><text x="0" y={Y(v) + 5}>{v}</text></g>)}
        <rect x={X(at) - 1} y="8" width="2" height={base - 8} fill="var(--mark)" />
        {drivers.slice(0, 3).map((d, k) => { const points = d.total.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`); return <g key={d.id} fill="none" stroke={colours[k]}><polyline points={points.join(' ')} strokeWidth="2.5" opacity=".4" /><polyline points={points.slice(0, at + 1).join(' ')} strokeWidth="4" /><circle cx={X(at)} cy={Y(d.total[at])} r="6" fill={colours[k]} stroke="none" /></g>; }).reverse()}
        {drivers.slice(0, 3).map((d, k) => <g key={d.id}><circle cx={left + 14} cy={22 + k * 24} r="5" fill={colours[k]} /><text data-name x={left + 26} y={27 + k * 24}>{d.name}</text></g>)}
        {rounds.map((r, i) => i % every ? null : <text key={r.round} x={X(i)} y={H - 6} textAnchor={i ? 'middle' : 'start'}>{r.code}</text>)}
      </svg>
      <input type="range" min={0} max={rounds.length - 1} value={at} onChange={e => setAt(Number(e.target.value))} aria-label={uk ? 'Етап сезону' : 'Round of the season'} aria-valuetext={`${round.name}. ${order.slice(0, 3).map(i => `${drivers[i].name} ${num(drivers[i].total[at])}`).join(', ')}`} />
    </div>
  </div>;
}
