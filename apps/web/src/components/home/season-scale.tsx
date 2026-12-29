'use client';
import { useEffect, useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import kit from '@/components/kit/kit.module.css';
import { FRAMES } from '@/components/media/frames';
import { ImageFrame } from '@/components/media/image-frame';
import type { PhotoView } from '@/components/media/view';
import { useOutlines } from './outlines';
import styles from './home.module.css';

export type ScaleSeason = { year: number; races: number; wins: number | null; champion: string | null; layouts: string[]; text: string;
  /** a photograph of that very season, when an approved one exists */ photo?: { src: string; width: number; alt: string; creator: string; license: string; licenseUrl: string; focus: PhotoView['focus']; files: PhotoView['files'] } | null };
/** Every season on one axis: the grey bar is the number of races, the dark one what the champion won of them. */
export function SeasonScale({ seasons, initial, locale, open }: { seasons: ScaleSeason[]; initial: number; locale: 'uk' | 'en'; open: string }) {
  const uk = locale === 'uk', [at, setAt] = useState(Math.max(0, seasons.findIndex(s => s.year === initial))), [width, setWidth] = useState(1300), box = useRef<HTMLDivElement>(null), paths = useOutlines();
  useEffect(() => { const read = () => setWidth(box.current?.clientWidth || 1300); read(); const watch = new ResizeObserver(read); if (box.current) watch.observe(box.current); return () => watch.disconnect(); }, []);
  const s = seasons[at], most = Math.max(...seasons.map(x => x.races)), H = width < 600 ? 96 : 130, step = width / seasons.length, bar = Math.max(1, step - Math.max(1.5, step * .24)), marks = [0, .25, .5, .75, 1].map(p => seasons[Math.round(p * (seasons.length - 1))].year);
  return <div data-testid="home-season-scale"><div className={styles.time}>
    <div className={styles.now}><p className={styles.year}>{s.year}</p><div aria-live="polite"><h3>{s.champion ?? (uk ? 'Чемпіона не визначено' : 'No champion recorded')}</h3><p className={kit.quiet}>{s.text}</p><Link className={kit.go} href={`/seasons/${s.year}`}>{open}<svg viewBox="0 0 26 14" aria-hidden="true"><path d="M0 7h24M18 1l6 6-6 6" /></svg></Link></div></div>
    {s.photo ? <figure className={styles.shot} data-photo data-testid="season-photo"><ImageFrame key={s.photo.src} source={s.photo.src} width={FRAMES['home-season'] * 1000} height={1000} natural={s.photo.width} fill focus={s.photo.focus} files={s.photo.files} sizes="(max-width: 700px) 100vw, 45vw" alt={s.photo.alt} label={String(s.year)} unavailable="" failed="" /><figcaption className={kit.caption}>{s.photo.creator}, <a href={s.photo.licenseUrl} rel="license noreferrer">{s.photo.license}</a></figcaption></figure>
    : <figure className={styles.shot}><div aria-hidden="true">{s.layouts.map((id, i) => <svg key={`${id}-${i}`} viewBox="-8 -8 516 516">{paths[id] && <path d={paths[id]} fill="none" stroke="currentColor" strokeWidth="13" strokeLinejoin="round" />}</svg>)}</div><figcaption className={kit.caption}>{uk ? `Траси сезону ${s.year}` : `Circuits of ${s.year}`}</figcaption></figure>}</div>
    <div ref={box} className={styles.scrub}><svg viewBox={`0 0 ${width} ${H}`} height={H} aria-hidden="true">{seasons.map((x, i) => { const h = x.races / most * H, k = (x.wins ?? 0) / most * H, on = i === at; return <g key={x.year} fill={on ? 'var(--accent-ink)' : 'var(--mark)'}><rect x={i * step} y={H - h} width={bar} height={h} opacity={on ? .42 : .55} /><rect x={i * step} y={H - k} width={bar} height={k} fill={on ? undefined : 'var(--ink)'} /></g>; })}</svg>
      <input type="range" min={0} max={seasons.length - 1} value={at} onChange={e => setAt(Number(e.target.value))} aria-label={uk ? 'Сезон' : 'Season'} aria-valuetext={[s.year, s.champion].filter(Boolean).join(', ')}
        onPointerMove={e => { if (e.pointerType !== 'mouse') return; const b = e.currentTarget.getBoundingClientRect(), i = Math.floor((e.clientX - b.left) / b.width * seasons.length); if (i >= 0 && i < seasons.length && i !== at) setAt(i); }} /></div>
    <p className={styles.axis} aria-hidden="true">{[...new Set(marks)].map(y => <span key={y}>{y}</span>)}</p>
    <p className={kit.legend}><span><i style={{ background: 'var(--mark)' }} />{uk ? 'гонки сезону' : 'races of the season'}</span><span><i style={{ background: 'var(--ink)' }} />{uk ? 'з них виграв чемпіон' : 'of them won by the champion'}</span></p></div>;
}
