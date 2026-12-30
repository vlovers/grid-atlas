import { Link } from '@/i18n/navigation';
import type { CircuitReadingModel } from '../editorial/circuit-reader-model';
import { kit } from '../kit';
import styles from './circuit.module.css';

const range = (years: number[]) => { const out: number[][] = []; for (const y of years) { const last = out.at(-1); if (last && last[1] === y - 1) last[1] = y; else out.push([y, y]); } return out.map(([a, b]) => a === b ? a : `${a}–${b}`).join(', '); };
/** Years of every driver who won here again and again, over the years in which the circuit was raced and how long its lap was. */
export function RepeatWinners({ model, locale, least }: { model: CircuitReadingModel; locale: 'uk' | 'en'; least: number }) {
  const uk = locale === 'uk', rows = model.driverWins.filter(d => d.count >= least).slice(0, 10).map(d => ({ ...d, years: model.records.filter(r => r.race.winners.some(w => w.driver_id === d.id)).map(r => r.race.season_year) }));
  const first = model.years[0], span = Math.max(1, model.years.at(-1)! - first), x = (y: number) => 230 + (y - first) / span * 990, height = rows.length * 42, lap = model.records.flatMap(r => r.event ? [{ year: r.race.season_year, km: Number(r.event.course_length_km) }] : []), longest = Math.max(1, ...lap.map(l => l.km));
  const ticks = [...new Set([first, ...model.chapters.map(c => c.first.race.season_year), model.years.at(-1)!])].filter((y, i, all) => !i || y === all.at(-1) || (x(y) - x(all[i - 1]) > 46 && x(all.at(-1)!) - x(y) > 46));
  return <><ol className={styles.kings}>{rows.map((d, i) => <li key={d.id} data-first={!i || undefined}><b>{d.count}</b><span><Link href={`/drivers/${d.id}`}>{d.name}</Link><small>{range(d.years)}</small></span></li>)}</ol>
    <figure className={styles.kingsChart}><svg viewBox={`0 0 1240 ${height + 62}`} role="img" aria-label={uk ? `Роки перемог: ${rows.map(d => `${d.name} ${range(d.years)}`).join('; ')}` : `Years of the wins: ${rows.map(d => `${d.name} ${range(d.years)}`).join('; ')}`}>
      {rows.map((d, i) => <g key={d.id}><a href={`/${locale}/drivers/${d.id}`} tabIndex={-1}><text data-name x="0" y={i * 42 + 24}>{d.name}</text></a><rect x="230" y={i * 42 + 18} width="990" height="1" fill="var(--line)" />{d.years.map(y => <circle key={y} cx={x(y)} cy={i * 42 + 18} r="9" fill={i ? 'var(--ink)' : 'var(--accent-ink)'}><title>{y}</title></circle>)}<text data-name x={x(d.years.at(-1)!) + 18} y={i * 42 + 24}>{d.count}</text></g>)}
      <text x="0" y={height + 36}>{uk ? 'Довжина кола' : 'Lap length'}</text>{lap.map((l, i) => <rect key={i} x={x(l.year) - 4} y={height + 40 - l.km / longest * 28} width="8" height={l.km / longest * 28} fill="var(--mark)"><title>{`${l.year}: ${l.km} km`}</title></rect>)}
      {ticks.map(y => <text key={y} x={x(y)} y={height + 60} textAnchor="middle">{y}</text>)}</svg></figure>
    <p className={kit.caption}>{uk ? 'Спільну перемогу зараховано кожному пілоту.' : 'A shared win counts for every driver of the car.'}</p></>;
}
