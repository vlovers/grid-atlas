'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { CircuitOutlineCredit } from '@/components/circuit-outline-credit';
import styles from './circuit-corner-map.module.css';

type CornerItem = { key: string; name: string | null; place: string | null; original: string | null; aliases: { name: string; period: string | null }[];
  numbers: number[]; points: [number, number][]; labels: [number, number][];
  parts: { body: string; links: { text: string; href: string }[]; race: { href: string; year: number } | null; event: boolean }[]; sources: { url: string; label: string }[] };
export type CornerView = { id: string; km: number; first: number; last: number; numbering: { year: number; source: string } | null;
  artwork: { d: string; source: string } | null; corners: CornerItem[] };

/** The outline is 500 units wide; numbers may stand a little outside it. */
const EDGE = 30, SPAN = 500 + 2 * EDGE, place = (n: number) => `${((n + EDGE) / SPAN) * 100}%`;

function Prose({ body, links }: Pick<CornerItem['parts'][number], 'body' | 'links'>) {
  const spots = links.map(l => ({ ...l, at: body.indexOf(l.text) })).filter(l => l.at >= 0).sort((a, b) => a.at - b.at);
  let at = 0;
  const parts = spots.flatMap(s => { if (s.at < at) return []; const before = body.slice(at, s.at); at = s.at + s.text.length; return [before, <Link key={s.at} href={s.href}>{s.text}</Link>]; });
  return <>{parts}{body.slice(at)}</>;
}

/** A corner without a sourced name is called by its number, or by its place where no dated map numbers it. */
const heading = (c: CornerItem, uk: boolean) => c.name ?? c.place ?? (c.numbers.length ? `${uk ? 'Поворот' : 'Turn'} ${c.numbers.join(', ')}` : uk ? 'Поворот без назви' : 'Unnamed corner');

function Story({ corner, uk, heading: Heading }: { corner: CornerItem; uk: boolean; heading: 'h3' | 'h4' }) {
  return <>
    {corner.numbers.length > 0 && (corner.name ?? corner.place) && <p className={styles.number}>{uk ? (corner.numbers.length > 1 ? 'Повороти' : 'Поворот') : (corner.numbers.length > 1 ? 'Turns' : 'Turn')} {corner.numbers.join(', ')}</p>}
    <Heading>{heading(corner, uk)}{corner.original && <small> {corner.original}</small>}{!corner.name && corner.place && <small> {uk ? 'без підтвердженої назви' : 'no confirmed name'}</small>}</Heading>
    {corner.aliases.length > 0 && <p className={styles.alias}>{uk ? 'Також' : 'Also'}: {corner.aliases.map(a => a.period ? `${a.name} (${a.period})` : a.name).join(', ')}</p>}
    {corner.parts.filter(x => !x.event).map(x => <p key={x.body} className={styles.prose}><Prose {...x} /></p>)}
    {corner.parts.some(x => x.event) && <ul className={styles.events} aria-label={uk ? 'Події на цьому повороті' : 'Events at this corner'}>{corner.parts.filter(x => x.event).map(x => <li key={x.body}><Prose {...x} />
      {x.race && <> <Link className={styles.race} href={x.race.href}>{uk ? `Гонка ${x.race.year} року` : `The ${x.race.year} race`}<span aria-hidden="true"> ↗</span></Link></>}</li>)}</ul>}
    {corner.parts.length === 0 && <p className={styles.prose}>{uk ? 'Для цієї конфігурації перевіреного опису поки немає.' : 'There is no checked description for this layout yet.'}</p>}
    {corner.sources.length > 0 && <details className={styles.sources}><summary>{uk ? 'Джерела' : 'Sources'} ({corner.sources.length})</summary><ul>{corner.sources.map(s => <li key={s.url}><a href={s.url} rel="noreferrer">{s.label} ↗</a></li>)}</ul></details>}
  </>;
}

/** `intro` is the page title: the map is the cover of the circuit, and on a phone it stands between the title and the text. */
export function CornerMap({ layouts, locale, intro }: { layouts: CornerView[]; locale: 'en' | 'uk'; intro?: ReactNode }) {
  const uk = locale === 'uk', id = useId(), panel = useRef<HTMLDivElement>(null);
  const [layoutId, setLayoutId] = useState(layouts[0].id), [cornerKey, setCornerKey] = useState(layouts[0].corners[0].key);
  const layout = layouts.find(l => l.id === layoutId) ?? layouts[0];
  const index = Math.max(0, layout.corners.findIndex(c => c.key === cornerKey)), corner = layout.corners[index];
  const years = (l: CornerView) => l.first === l.last ? `${l.first}` : `${l.first}–${l.last}`;
  const title = (c: CornerItem) => heading(c, uk);
  const open = (key: string, reveal: boolean) => { setCornerKey(key);
    if (reveal) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); };
  const l10n = (km: number) => km.toLocaleString(uk ? 'uk-UA' : 'en-GB');
  const step = (by: number) => open(layout.corners[(index + by + layout.corners.length) % layout.corners.length].key, false);
  return <><div className={styles.explorer}><div className={styles.head}>{intro}
    {layouts.length > 1 && <div className={styles.layouts} role="group" aria-label={uk ? 'Конфігурація траси' : 'Circuit layout'}>
      {layouts.map(l => <button type="button" key={l.id} aria-pressed={l.id === layout.id} onClick={() => setLayoutId(l.id)}>{years(l)}</button>)}
    </div>}
    <p className={styles.length}><b>{l10n(layout.km)} {uk ? 'км' : 'km'}</b> {years(layout)}</p></div>
      {layout.artwork && <figure className={styles.figure}>
        <div className={styles.map} data-testid="corner-map" data-layout={layout.id} role="group" aria-label={uk ? `Карта поворотів, ${years(layout)}` : `Corner map, ${years(layout)}`}>
          <svg viewBox={`${-EDGE} ${-EDGE} ${SPAN} ${SPAN}`} aria-hidden="true" focusable="false" data-outline={layout.id}><path d={layout.artwork.d} />{layout.corners.flatMap(c => c.points.map((p, i) => <g key={`${c.key}-${i}`} data-current={c.key === corner.key || undefined}>
            <line x1={p[0]} y1={p[1]} x2={c.labels[i][0]} y2={c.labels[i][1]} /><circle cx={p[0]} cy={p[1]} r={5} /></g>))}</svg>
          {layout.corners.flatMap(c => c.points.map((_, i) => <button type="button" key={`${c.key}-${i}`} style={{ left: place(c.labels[i][0]), top: place(c.labels[i][1]) }}
            aria-pressed={c.key === corner.key} aria-controls={`${id}-panel`} aria-label={c.numbers[i] && (c.name ?? c.place) ? `${c.numbers[i]}, ${title(c)}` : title(c)} onClick={() => open(c.key, true)}>
            {c.numbers[i] ?? <span aria-hidden="true">•</span>}</button>))}
        </div>
        <figcaption><CircuitOutlineCredit source={layout.artwork.source} locale={locale} annotated />. {uk ? 'Позначки додано приблизно; це ілюстрація, а не масштабна карта.' : 'Markers are approximate; an illustration, not a scale map.'}{' '}
          {layout.numbering ? <a href={layout.numbering.source}>{uk ? `Нумерація: схема FIA ${layout.numbering.year} року` : `Numbering: FIA map, ${layout.numbering.year}`} ↗</a> : (uk ? 'Для цієї конфігурації датованої схеми з номерами не знайдено, тому номерів немає.' : 'No dated numbered map of this layout was found, so it carries no numbers.')}</figcaption>
      </figure>}
      <div className={styles.side}>
        <div id={`${id}-panel`} ref={panel} className={styles.panel} aria-live="polite" data-testid="corner-panel" data-corner={corner.key}><Story corner={corner} uk={uk} heading="h3" /></div>
        <div className={styles.steps}><button type="button" onClick={() => step(-1)}>← {uk ? 'Попередній' : 'Previous'}</button><button type="button" onClick={() => step(1)}>{uk ? 'Наступний' : 'Next'} →</button></div>
      </div>
    </div>
    <div className={styles.below}><ol className={styles.index} aria-label={uk ? 'Повороти за порядком кола' : 'Corners in lap order'}>{layout.corners.map(c => <li key={c.key}><button type="button" aria-pressed={c.key === corner.key} aria-controls={`${id}-panel`} onClick={() => open(c.key, true)}>
      {c.numbers.length > 0 && (c.name ?? c.place) && <span>{c.numbers.join('/')}</span>}{title(c)}</button></li>)}</ol>
    <details className={styles.all}><summary>{uk ? 'Прочитати всі повороти поспіль' : 'Read all the corners in order'}</summary>
      {layout.corners.map(c => <article key={c.key}><Story corner={c} uk={uk} heading="h4" /></article>)}</details></div></>;
}
