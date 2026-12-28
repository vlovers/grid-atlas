/** What the last race decided. Only for seasons where every result counted and no bonus point could change hands. */
const TABLES: { from: number; to: number; points: number[] }[] = [
  { from: 1991, to: 2002, points: [10, 6, 4, 3, 2, 1] },
  { from: 2003, to: 2009, points: [10, 8, 6, 5, 4, 3, 2, 1] },
  { from: 2010, to: 2018, points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1] }, // 2019–2024 also gave a point for the fastest lap
  { from: 2025, to: 2026, points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1] },
];
/** Before 1991 only the best results counted, so moving one finish could change which results are dropped. */
export function finalRacePoints(season: number): number[] | null {
  const table = TABLES.find(t => season >= t.from && season <= t.to)?.points;
  return table ? table.map(p => season === 2014 ? p * 2 : p) : null;
}
export type Contender = { id: string; name: string; /** championship points before the race */ before: number; /** how it really ended; null without a classified finish */ finish: number | null; /** counts of first, second, third … places before the race */ places: number[] };
export type TitleRace = { points: number[]; contenders: Contender[] };

export function titleRace(season: number, standings: readonly { id: string; name: string; total: number }[], entries: ReadonlyMap<string, readonly { final: boolean; position: number | null; points: number | null }[]>): TitleRace | null {
  const points = finalRacePoints(season);
  if (!points || standings.length < 2) return null;
  const rows: Contender[] = [];
  for (const row of standings) {
    const own = entries.get(row.id), last = own?.filter(e => e.final) ?? [];
    if (!own || last.length !== 1) return null;
    const finish = last[0].position, scored = last[0].points ?? 0;
    // The table has to reproduce what was really awarded, otherwise the rules of that day were different.
    if (scored !== (finish ? points[finish - 1] ?? 0 : 0)) return null;
    const places: number[] = [];
    for (const e of own) if (!e.final && e.position) places[e.position - 1] = (places[e.position - 1] ?? 0) + 1;
    rows.push({ id: row.id, name: row.name, before: row.total - scored, finish, places: Array.from(places, n => n ?? 0) });
  }
  const lead = Math.max(...rows.map(r => r.before)), contenders = rows.filter(r => r.before + points[0] >= lead);
  if (contenders.length < 2) return null;
  // The model has to name the real champion for the real finishes.
  return champion({ points, contenders }, contenders.map(c => c.finish))?.id === standings[0].id ? { points, contenders } : null;
}

/** Points first, then more wins, then more second places and so on. */
export function champion({ points, contenders }: TitleRace, finishes: readonly (number | null)[]) {
  const table = contenders.map((c, i) => { const f = finishes[i], places = [...c.places]; if (f) { while (places.length < f) places.push(0); places[f - 1] += 1; } return { ...c, total: c.before + (f ? points[f - 1] ?? 0 : 0), places }; });
  const order = [...table].sort((a, b) => { if (a.total !== b.total) return b.total - a.total; for (let i = 0; i < 40; i += 1) { const d = (b.places[i] ?? 0) - (a.places[i] ?? 0); if (d) return d; } return 0; });
  const [first, second] = order, tie = first.total === second.total, decided = tie ? Array.from({ length: 40 }, (_, i) => i).find(i => (first.places[i] ?? 0) !== (second.places[i] ?? 0)) : undefined;
  return { ...first, second, tie, decidedBy: decided === undefined ? null : { place: decided + 1, first: first.places[decided] ?? 0, second: second.places[decided] ?? 0 } };
}
