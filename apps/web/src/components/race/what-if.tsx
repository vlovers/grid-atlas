'use client';
import { useState } from 'react';
import { champion, type TitleRace } from '@/lib/title-race';
import styles from './race.module.css';

export function WhatIf({ race, locale }: { race: TitleRace; locale: 'uk' | 'en' }) {
  const uk = locale === 'uk', out = Math.max(race.points.length + 1, ...race.contenders.map(c => c.finish ?? 0)), real = race.contenders.map(c => c.finish ?? out);
  const [finish, setFinish] = useState(real), result = champion(race, finish.map(f => f > race.points.length ? null : f));
  const place = (f: number) => f > race.points.length ? (uk ? 'без очок' : 'no points') : uk ? `${f} місце` : `P${f}`;
  const move = (index: number, value: number) => setFinish(old => {
    const next = [...old]; next[index] = value;
    // two cars cannot finish in the same scoring place: the other one gives way
    for (let guard = 0; guard < 9; guard += 1) { const other = next.findIndex((f, i) => i !== index && f <= race.points.length && next.some((g, j) => j !== i && g === f)); if (other < 0) break; next[other] = next[other] < out ? next[other] + 1 : next[other] - 1; }
    return next;
  });
  const asItWas = finish.every((f, i) => f === real[i]), tie = result.decidedBy;
  return <section className={styles.whatIf} aria-labelledby="what-if-title" data-testid="title-what-if">
    <h3 id="what-if-title">{uk ? 'А якби вони фінішували інакше?' : 'What if they had finished differently?'}</h3>
    <p>{uk ? 'Перед гонкою: ' : 'Before the race: '}{race.contenders.map(c => `${c.name} ${String(c.before).replace('.', uk ? ',' : '.')}`).join(', ')}. {uk ? 'Оберіть місця.' : 'Choose the places.'}</p>
    {race.contenders.map((c, i) => <label key={c.id}><span>{c.name}</span><output>{place(finish[i])}</output>
      <input type="range" min={1} max={out} value={finish[i]} onChange={e => move(i, Number(e.target.value))} aria-valuetext={place(finish[i])} /></label>)}
    <div role="status"><strong>{uk ? 'Чемпіон' : 'Champion'} – {result.name}</strong>
      <p>{result.total} {uk ? 'проти' : 'to'} {result.second.total}.{tie && (uk ? ` Очок порівну, тож вирішує кількість ${tie.place === 1 ? 'перемог' : `${tie.place}-х місць`}: ${tie.first} проти ${tie.second}.` : ` Level on points, so ${tie.place === 1 ? 'wins' : `places in P${tie.place}`} decide: ${tie.first} to ${tie.second}.`)}{asItWas && (uk ? ' Саме так і сталося.' : ' That is how it ended.')}</p></div>
  </section>;
}
