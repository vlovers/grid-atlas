import { getConnectionPage } from "@/lib/explorer-page";
import { Section, kit } from "@/components/kit";
import tools from "@/components/kit/tools.module.css";
import { knownName } from "@/content/known-name";
import { plural, type Locale } from "@/content/names";
import styles from "./connections.module.css";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ locale: string; kind: string; id: string }>;
  searchParams: Promise<{ year?: string; offset?: string }>;
};
const validId = (s: string) =>
  /^[1-9][0-9]{0,18}$/.test(s) && BigInt(s) <= 9223372036854775807n;

export default async function CompleteConnections({
  params,
  searchParams,
}: PageProps) {
  const { locale, kind, id } = await params;
  const { year, offset } = await searchParams;
  if (
    !["uk", "en"].includes(locale) ||
    !["drivers", "constructors"].includes(kind) ||
    !validId(id) ||
    typeof year !== "string" ||
    !/^[0-9]{4}$/.test(year) ||
    Number(year) < 1950 ||
    Number(year) > 2200 ||
    (offset !== undefined &&
      (!/^(0|[1-9][0-9]{0,5})$/.test(offset) || Number(offset) > 100000))
  )
    notFound();
  const position = Number(offset ?? "0");
  const data = await getConnectionPage(
    kind as "drivers" | "constructors",
    id,
    Number(year),
    position,
  );
  const uk = locale === "uk";
  const base = `/${locale}/explorer/connections/${kind}/${id}?year=${year}&offset=`;
  const graphUrl = `/${locale}/explorer/${kind}/${id}?year=${year}`;
  const from = kind === "constructors" ? "constructor" : "driver";
  const most = Math.max(1, ...data.neighbors.map((n) => n.races));
  return (
    <div className={kit.page}>
      <header className={tools.top}><div>
        <p className={kit.kick}><a href={graphUrl}>{uk ? "Повернутися до графа" : "Back to graph"}</a></p>
        <h1 className={kit.h1}>{knownName(kind === "drivers" ? "driver" : "constructor", data.focus.name, locale as Locale)} · {year}</h1>
        <p className={tools.lead}>{uk ? "Повний список зв’язків за результатами гонок, сторінками по 25." : "Browse all observed result-record associations, 25 per page."}</p></div></header>
      <Section id="all-connections" title={uk ? "Усі зв’язки сезону" : "All season connections"} note={<span role="status">{uk ? "Записи" : "Records"}: {data.total === 0 ? 0 : position + 1}–{Math.min(position + data.neighbors.length, data.total)} / {data.total}</span>}>
        {data.neighbors.length === 0 ? <p>{uk ? "На цій сторінці немає записів." : "No records on this page."}</p> : (
          <ol start={position + 1} className={styles.list}>{data.neighbors.map((n) => {
            const driverId = kind === "constructors" ? n.entity_id : id, constructorId = kind === "constructors" ? id : n.entity_id;
            return <li key={n.entity_id}>
              <a href={`/${locale}/${data.neighbor_type === "driver" ? "drivers" : "constructors"}/${n.entity_id}`}><strong>{knownName(kind === "drivers" ? "constructor" : "driver", n.name, locale as Locale)}</strong></a>
              <i aria-hidden="true" style={{ "--w": n.races / most } as React.CSSProperties} />
              <span>{plural(n.races, locale as Locale, ["гонка", "гонки", "гонок"], ["race", "races"])}{n.result_entries !== n.races && `, ${plural(n.result_entries, locale as Locale, ["запис", "записи", "записів"], ["result entry", "result entries"])}`}</span>
              <a href={`/${locale}/explorer/evidence/${driverId}/${constructorId}?year=${year}&from=${from}&selected=${n.entity_id}`}>{uk ? "Переглянути гонки" : "View race evidence"}</a>
            </li>;
          })}</ol>
        )}
        <nav className={tools.pages} aria-label={uk ? "Сторінки зв’язків" : "Connection pages"}>
          {position > 0 && <a href={base + Math.max(0, position - 25)}>← {uk ? "Назад" : "Previous"}</a>}
          {data.next_offset !== null && <a href={base + data.next_offset}>{uk ? "Наступні 25 →" : "Next 25 →"}</a>}
        </nav>
        <p className={kit.caption}>{uk ? "Зв’язки базуються на імпортованих результатах; це не підтвердження контрактів чи офіційних стартів." : "Imported result associations do not establish contracts or official starts."}</p>
      </Section>
    </div>
  );
}
