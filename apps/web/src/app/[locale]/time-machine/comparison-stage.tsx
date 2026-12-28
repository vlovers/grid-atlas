"use client";
import { useEffect, useState } from "react";
import type {
  TimeMachineComparison,
  TimeMachineCount,
} from "@/lib/time-machine-contract";
import {
  comparisonRows,
  eraSummary,
  comparisonWindow,
  type ComparisonRow,
} from "./comparison-model";
import { machineCopy } from "./copy";
import { plural } from "@/content/plural";
import kit from "@/components/kit/kit.module.css";
import tools from "@/components/kit/tools.module.css";
import styles from "./time-machine.module.css";
type Props = {
  comparison: TimeMachineComparison;
  locale: "en" | "uk";
  selectedId?: string;
  labels: { races: string; entries: string; wins: string };
};
export function ComparisonStage({
  comparison: data,
  locale,
  selectedId,
  labels,
}: Props) {
  const t = machineCopy[locale];
  const rows = comparisonRows(data);
  const [id, setId] = useState(
    rows.find((row) => row.entity_id === selectedId)?.entity_id ??
      rows[0]?.entity_id ??
      "",
  );
  const [filter, setFilter] = useState<"all" | ComparisonRow["status"]>("all");
  const selected = rows.find((row) => row.entity_id === id) ?? rows[0];
  const filtered = rows.filter(
    (row) => filter === "all" || row.status === filter,
  );
  const window = comparisonWindow(filtered, id);
  const from = eraSummary(rows, "from");
  const to = eraSummary(rows, "to");
  const kind = data.focus.entity_type;
  const focusKind = kind === "driver" ? "drivers" : "constructors";
  const otherKind = kind === "driver" ? "constructors" : "drivers";
  const choose = (next: string) => {
    setId(next);
    const url = new URL(globalThis.window.location.href);
    url.searchParams.set("selected", next);
    globalThis.window.history.pushState(
      null,
      "",
      url.pathname + url.search + url.hash,
    );
  };
  useEffect(() => {
    const sync = () => {
      setId(
        new URL(globalThis.window.location.href).searchParams.get("selected") ??
          data.added[0]?.entity_id ??
          data.removed[0]?.entity_id ??
          data.unchanged[0]?.entity_id ??
          "",
      );
      setFilter("all");
    };
    globalThis.window.addEventListener("popstate", sync);
    return () => globalThis.window.removeEventListener("popstate", sync);
  }, [data]);
  const evidence = (year: number) =>
    `/${locale}/explorer/evidence/${kind === "driver" ? data.focus.entity_id : selected?.entity_id}/${kind === "constructor" ? data.focus.entity_id : selected?.entity_id}?year=${year}&from=${kind}&selected=${selected?.entity_id}`;
  const uk = locale === "uk";
  const most = Math.max(1, ...rows.flatMap((row) => [row.from?.races ?? 0, row.to?.races ?? 0]));
  const heading = (side: "from" | "to", year: number, summary: ReturnType<typeof eraSummary>) => <div>
    <a href={`/${locale}/seasons/${year}`} aria-label={`${t.season} ${year}`}>{year}</a>
    <p>{side === "from" ? t.earlier : t.later}<br />{kind === "driver" ? plural(summary.associations, locale, ["команда", "команди", "команд"], ["team", "teams"]) : plural(summary.associations, locale, ["пілот", "пілоти", "пілотів"], ["driver", "drivers"])}, {plural(summary.resultEntries, locale, ["результат", "результати", "результатів"], ["result", "results"])}</p>
  </div>;
  const side = (row: ComparisonRow, key: "from" | "to") => <span>{row[key] ? <><i aria-hidden="true" style={{ "--w": row[key]!.races / most } as React.CSSProperties} /><b>{row[key]!.races}</b></> : <>{uk ? "немає записів" : "no records"}</>}</span>;
  const era = (key: "from" | "to", year: number) => <section aria-label={`${key === "from" ? t.earlier : t.later} ${year}`} key={`${key}:${selected?.entity_id}`}>
    <h4>{year}</h4>
    <EraCounts counts={selected?.[key] ?? null} labels={labels} locale={locale} />
    {selected?.[key] && <nav className={tools.links} aria-label={`${year}: ${t.association}`}>
      <a href={evidence(year)}>{t.evidence}</a>
      <a href={`/${locale}/explorer/${otherKind}/${selected.entity_id}?year=${year}&selected=${data.focus.entity_id}`}>{t.reciprocal}</a>
    </nav>}
  </section>;
  return (
    <section className={styles.stage} data-testid="comparison-stage" aria-label={uk ? "Інтерактивне порівняння" : "Interactive comparison"}>
      <div className={styles.headings}>
        {heading("from", data.from_year, from)}<p>{t.bars}</p>{heading("to", data.to_year, to)}
      </div>
      {rows.length > 1 && <div className={`${kit.chips} ${styles.filters}`} role="group" aria-label={t.filter}>
        {(["all", "added", "removed", "unchanged"] as const).map((value) => (
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => {
            setFilter(value);
            const row = rows.find((row) => value === "all" || row.status === value);
            if (row) choose(row.entity_id);
          }}>{value === "all" ? t.all : t[value]}<span>{value === "all" ? rows.length : data[value].length}</span></button>
        ))}
      </div>}
      <div className={styles.rows} role="group" aria-label={t.browse}>
        {window.rows.map((row) => <button type="button" key={row.entity_id} aria-pressed={row.entity_id === selected?.entity_id} onClick={() => choose(row.entity_id)}>{side(row, "from")}<strong>{row.name}</strong>{side(row, "to")}</button>)}
      </div>
      {!filtered.length && <p role="status">{t.noRows}</p>}
      {filtered.length > window.rows.length && <nav className={styles.windowNav} aria-label={t.browse}>
        <button disabled={window.start === 0} onClick={() => choose(filtered[window.start - 1].entity_id)}>← {t.previous}</button>
        <span>{filtered.length ? window.start + 1 : 0}–{window.start + window.rows.length} / {filtered.length}</span>
        <button disabled={window.start + window.rows.length >= filtered.length} onClick={() => choose(filtered[window.start + window.rows.length].entity_id)}>{t.next} →</button>
      </nav>}
      {selected && <div className={styles.pair}>
        <header aria-live="polite"><h3>{selected.name}</h3><p>{t[selected.status]}{selected.status === "unchanged" ? `. ${t.same}` : ""}</p></header>
        <div className={styles.eras}>{era("from", data.from_year)}{era("to", data.to_year)}</div>
        <nav className={tools.links} aria-label={t.association}>
          <a href={`/${locale}/${otherKind}/${selected.entity_id}`}>{t.profile}</a>
          <a href={`/${locale}/time-machine?kind=${kind}&id=${data.focus.entity_id}&from=${data.from_year}&to=${data.to_year}&selected=${selected.entity_id}`}>{t.share}</a>
          <a href={`/${locale}/${focusKind}/${data.focus.entity_id}`}>{uk ? "Профіль у фокусі" : "Focus profile"}: {data.focus.name}</a>
        </nav>
      </div>}
      <noscript><p>{uk ? "Повне порівняння доступне у детальному списку нижче." : "The complete comparison is available in the detailed list below."}</p></noscript>
    </section>
  );
}
function EraCounts({
  counts,
  locale,
  labels,
}: {
  counts: TimeMachineCount | null;
  locale: "en" | "uk";
  labels: Props["labels"];
}) {
  const t = machineCopy[locale];
  return counts ? (
    <dl className={styles.eraCounts}>
      <div>
        <dt>{labels.races}</dt>
        <dd>{counts.races}</dd>
      </div>
      <div>
        <dt>{labels.entries}</dt>
        <dd>{counts.result_entries}</dd>
      </div>
      <div>
        <dt>{labels.wins}</dt>
        <dd>{counts.winning_races}</dd>
      </div>
    </dl>
  ) : (
    <div className={styles.unknown}>
      <strong>{t.unknown}</strong>
      <p>{t.unknownNote}</p>
    </div>
  );
}
