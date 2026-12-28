import { EditorialSelect } from '@/components/editorial/select';
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getData, type CatalogueEntity, type Season } from "@/lib/api";
import {
  getExplorerGraph,
  getConstructorExplorerGraph,
} from "@/lib/explorer-api";
import { CareerState } from "@/components/history-atlas/career-state";
import { AtlasWorkbench } from "@/components/history-atlas/workbench";
import { historyAtlasCopy } from "@/components/history-atlas/copy";
import {
  atlasHref,
  atlasId,
  atlasYear,
  parseAtlasCareer,
  parseTrail,
  encodeTrail,
  SEARCH_SIZE,
  type AtlasKind,
} from "@/components/history-atlas/model";
import { recordedCareer, careerPartners, suggestedComparisons } from "@/lib/recorded-career";
import { glossary } from "@/content/glossary";
import { Note, Photo, Section, kit, photosOf } from "@/components/kit";
import { shownGraph } from "@/components/explorer/shown";
import { SeasonRail } from "@/components/kit/season-rail";
import tools from "@/components/kit/tools.module.css";
import { knownName } from "@/content/known-name";
import { personName, plural, yearRanges } from "@/content/names";
import styles from "@/components/history-atlas/history-atlas.module.css";

export const dynamic = "force-dynamic";
type Query = Record<string, string | string[] | undefined>;
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Query>;
};
const one = (value: Query[string]) =>
  typeof value === "string" ? value : undefined;
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = historyAtlasCopy[locale === "en" ? "en" : "uk"];
  return {
    title: t.title,
    description: t.intro,
    robots: { index: false, follow: true },
  };
}
export default async function AtlasPage({ params, searchParams }: Props) {
  const { locale: rawLocale } = await params;
  if (rawLocale !== "uk" && rawLocale !== "en") notFound();
  const locale = rawLocale;
  const t = historyAtlasCopy[locale];
  const q = await searchParams;
  const kind: AtlasKind = q.kind === "constructor" ? "constructor" : "driver";
  const route = kind === "driver" ? "drivers" : "constructors";
  const id = one(q.id);
  if (q.id !== undefined && !atlasId(id)) notFound();
  const query = (one(q.q) ?? "").trim().slice(0, 100);
  const offset =
    typeof q.offset === "string" &&
    /^(0|[1-9][0-9]{0,5})$/.test(q.offset) &&
    Number(q.offset) <= 99996
      ? Number(q.offset)
      : 0;
  const validYear =
    q.year === undefined ||
    (typeof q.year === "string" &&
      /^\d{4}$/.test(q.year) &&
      atlasYear(Number(q.year)));
  const validKind =
    q.kind === undefined || q.kind === "driver" || q.kind === "constructor";
  const selected = atlasId(q.selected) ? q.selected : undefined;
  const trail = parseTrail(q.trail);
  const badTrail = q.trail !== undefined && encodeTrail(trail) !== q.trail;
  const [seasons, identities, careerRows] = await Promise.all([
    getData<Season>("/api/seasons"),
    !id || q.q !== undefined
      ? getData<CatalogueEntity>(
          `/api/${route}?${new URLSearchParams({ q: query, limit: String(SEARCH_SIZE), offset: String(offset), ...(query ? {} : { sort: "titles" }) })}`,
        )
      : Promise.resolve([]),
    id
      ? getData<unknown>(`/api/${route}/${id}/career?locale=${locale}`)
      : Promise.resolve(null),
  ]);
  const raw = careerRows ? parseAtlasCareer(careerRows, kind, id!) : null, career = raw && { ...raw, name: knownName(kind, raw.name, locale) };
  const discovery = careerRows ? recordedCareer(careerRows, kind, id!) : null;
  const other = kind === "driver" ? "constructor" : "driver";
  const partners = discovery ? careerPartners(discovery).map(p => ({ ...p, full: p.name, name: knownName(other, p.name, locale) })) : [];
  const words = glossary[locale];
  const careerQuery = (one(q.careerQ) ?? '').trim().slice(0,100);
  const requestedCareerPage = typeof q.careerPage === 'string' && /^(0|[1-9][0-9]{0,4})$/.test(q.careerPage) ? Number(q.careerPage) : 0;
  const matchingPartners = partners.filter(p => `${p.name} ${p.full}`.toLocaleLowerCase(locale).includes(careerQuery.toLocaleLowerCase(locale)));
  const careerPage = Math.min(requestedCareerPage, Math.max(0, Math.ceil(matchingPartners.length / 12) - 1));
  const visiblePartners = matchingPartners.slice(careerPage * 12, careerPage * 12 + 12);
  const year = validYear
    ? q.year === undefined
      ? career?.years.at(-1)
      : Number(q.year)
    : undefined;
  const seasonConnections = discovery && year !== undefined ? discovery.observations.filter(o => o.year === year).length : undefined;
  const graphReader =
    kind === "driver" ? getExplorerGraph : getConstructorExplorerGraph;
  const graph =
    id && year !== undefined && validKind ? shownGraph(await graphReader(id, year), locale) : null;
  const names = await Promise.allSettled(
    trail.map((s) =>
      (s.kind === "driver" ? getExplorerGraph : getConstructorExplorerGraph)(
        s.id,
        s.year,
      ).then((g) => shownGraph(g, locale).nodes.find((n) => n.key === g.focus)!.name),
    ),
  );
  const uk = locale === "uk", results = (n: number) => plural(n, locale, ["результат", "результати", "результатів"], ["result", "results"]);
  const searchHref = (nextOffset: number) =>
    `/${locale}/atlas?${new URLSearchParams({ kind, q: query, offset: String(nextOffset) })}`;
  const perYear = (y: number) => discovery?.observations.filter(o => o.year === y).reduce((n, o) => n + o.entries, 0) ?? 0;
  const first = career?.years[0] ?? 0, span = (career?.years.at(-1) ?? 0) - first + 1;
  const most = Math.max(1, ...visiblePartners.flatMap(p => p.seasons.map(s => s.entries)));
  const external = (careerRows?.[0] as { external_id?: string } | undefined)?.external_id, photo = external ? photosOf({ type: kind, id: external })[0] : undefined;
  const picker = <form method="get" className={tools.picker}>
    <label>{t.kind}<EditorialSelect name="kind" defaultValue={kind}><option value="driver">{t.driver}</option><option value="constructor">{t.constructor}</option></EditorialSelect></label>
    <label>{t.query}<input name="q" type="search" maxLength={100} defaultValue={query} /></label>
    <button type="submit" className={tools.go}>{t.find}</button>
  </form>;
  const found = (!career || q.q !== undefined) && <>
    <ul className={tools.starts} aria-label={t.results}>{identities.map(entity => <li key={entity.id}><a href={atlasHref(locale, { kind, id: entity.id })}><strong>{personName(entity, locale)}</strong>
      <span>{entity.first_season ? [entity.first_season === entity.last_season ? entity.first_season : `${entity.first_season}–${entity.last_season}`, entity.wins ? plural(entity.wins, locale, ["перемога", "перемоги", "перемог"], ["win", "wins"]) : null].filter(Boolean).join(", ") : entity.external_id}</span></a></li>)}</ul>
    {!identities.length && <p role="status" className={tools.empty}>{t.noResults}</p>}
    <nav className={tools.pages} aria-label={t.results}>
      {offset > 0 && <a href={searchHref(Math.max(0, offset - SEARCH_SIZE))}>← {t.previous}</a>}
      {identities.length === SEARCH_SIZE && offset + SEARCH_SIZE <= 99996 && <a href={searchHref(offset + SEARCH_SIZE)}>{t.next} →</a>}
    </nav>
  </>;
  return (
    <div className={kit.page}>
      <header className={tools.top}>
        <div>
          {career && <p className={kit.kick}><a href={`/${locale}/atlas`}>{t.title}</a></p>}
          <h1 className={kit.h1}>{career?.name ?? t.title}</h1>
          <p className={tools.lead}>{career ? words.focusIntro : t.intro}</p>
        </div>
        {career && <dl className={tools.facts} data-testid="atlas-focus-facts">
          <div><dt>{words.available}</dt><dd>{career.years.length}</dd></div><div><dt>{words.seasonConnections}</dt><dd>{seasonConnections ?? "–"}</dd></div><div><dt>{words.careerConnections}</dt><dd>{partners.length}</dd></div>
        </dl>}
        {photo && <div className={styles.portrait}><Photo asset={photo} label={career!.name} locale={locale} /></div>}
      </header>
      {career ? <details className={tools.change} open={q.q !== undefined}><summary>{words.changeSubject}</summary>{picker}{found}</details> : <>{picker}{found}</>}
      {(!validYear || !validKind || (q.selected !== undefined && !selected)) && <p className={tools.notice} role="alert">{t.invalid}</p>}
      {badTrail && <p role="status" className={tools.notice}>{t.invalidTrail}</p>}
      {career && <>
        {trail.length > 0 && <><nav className={tools.trail} aria-label={t.trail}>
          {trail.map((s, i) => <a key={`${i}:${s.kind}:${s.id}`} href={atlasHref(locale, s, trail.slice(0, i))}><span aria-hidden="true">← </span>{names[i].status === "fulfilled" ? names[i].value : `${t[s.kind]} #${s.id}`} · {s.year}</a>)}
          <span aria-current="page">{career.name}{year !== undefined ? ` · ${year}` : ""}</span><a href={`/${locale}/atlas`}>{t.restart}</a>
        </nav>{trail.length === 6 && <p className={kit.caption}>{t.trailLimit}</p>}</>}
        <Section id="atlas-seasons" className={styles.seasons} title={t.timeline} more={<form method="get" className={styles.year}>
          <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />{trail.length > 0 && <input type="hidden" name="trail" value={encodeTrail(trail)} />}
          <label><span className={styles.srOnly}>{t.season}</span><EditorialSelect name="year" defaultValue={year} aria-label={t.season}>
            {year !== undefined && !seasons.some(s => s.year === year) && <option value={year}>{year}</option>}
            <optgroup label={words.available}>{career.years.map(y => <option key={y} value={y}>{y}</option>)}</optgroup>
            <optgroup label={uk ? "Інші сезони архіву" : "Other archive seasons"}>{[...seasons].filter(s => !career.years.includes(s.year)).sort((a, b) => a.year - b.year).map(s => <option key={s.year} value={s.year}>{s.year}</option>)}</optgroup>
          </EditorialSelect></label><button type="submit" className={styles.open}>{t.open}</button></form>}>
          {career.years.length ? <SeasonRail label={t.timeline} current={year} years={career.years.map(y => ({ year: y, count: perYear(y), text: `${y}: ${results(perYear(y))}`, href: atlasHref(locale, { kind, id, year: y }, trail) }))} /> : <p role="status" className={tools.empty}>{t.noYears}</p>}
          {career.years.length > 0 && <p className={kit.caption}>{uk ? "Висота стовпчика – кількість результатів у сезоні." : "The height of a column is the number of results in that season."} {t.timelineNote}</p>}
        </Section>
      </>}
      <div id="atlas-season" />
      {graph && <AtlasWorkbench key={`${kind}:${id}:${year}:${encodeTrail(trail)}`} graph={graph} locale={locale} initialSelected={selected} trail={trail}
        totalConnections={seasonConnections !== undefined && seasonConnections >= graph.edges.length ? seasonConnections : undefined} />}
      {discovery && <CareerState><Section id="atlas-career" testId="atlas-career-overview" title={words.overview} note={plural(matchingPartners.length, locale, ["зв’язок", "зв’язки", "зв’язків"], ["connection", "connections"])}>
        {partners.length > 12 && <form method="get" action={`/${locale}/atlas#atlas-career`} className={tools.picker} data-plain style={{ margin: "0 0 26px" }}>
          <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />{year !== undefined && <input type="hidden" name="year" value={year} />}<input type="hidden" name="selected" value={selected ?? ""} disabled={!selected} />{trail.length > 0 && <input type="hidden" name="trail" value={encodeTrail(trail)} />}
          <label>{uk ? "Ім’я або назва в історії кар’єри" : "Find a name in this career"}<input name="careerQ" type="search" maxLength={100} defaultValue={careerQuery} /></label><button type="submit" className={tools.go}>{uk ? "Знайти" : "Find"}</button>
        </form>}
        {visiblePartners.length ? <ol className={styles.lanes} style={{ "--years": span } as React.CSSProperties} start={careerPage * 12 + 1}>
          <li aria-hidden="true" className={styles.axis}><span /><div>{career!.years.filter((y, i, all) => i === 0 || i === all.length - 1 || (span <= 14 || (y % 10 === 0 && y - first > span * .06 && all.at(-1)! - y > span * .06))).map(y => <b key={y} data-near={(y !== first && y - first < span * .16) || (y !== first + span - 1 && first + span - 1 - y < span * .16) || undefined} style={{ gridColumn: y - first + 1 }}>{y}</b>)}</div></li>
          {visiblePartners.map(partner => <li key={partner.id}>
            <h3>{partner.name}</h3>
            {/* the same season maps are listed in words below; the lane is the quick way for a pointer */}
            <div className={styles.lane} aria-hidden="true">{partner.seasons.map(s => <a key={s.year} tabIndex={-1} style={{ gridColumn: s.year - first + 1, "--h": s.entries / most } as React.CSSProperties} data-on={s.year === year || undefined} title={`${partner.name}, ${s.year}: ${results(s.entries)}`} href={atlasHref(locale, { kind, id, year: s.year, selected: partner.id }, trail)}><i /></a>)}</div>
            <details><summary>{yearRanges(partner.seasons.map(s => s.year))}<span className={styles.srOnly}>. {words.raceEvidence}</span></summary>
              <ul>{partner.seasons.map(s => <li key={s.year}><a href={`/${locale}/explorer/evidence/${kind === "driver" ? id : partner.id}/${kind === "constructor" ? id : partner.id}?year=${s.year}&from=${kind}&selected=${partner.id}`}>{s.year}: {results(s.entries)}</a></li>)}</ul></details>
          </li>)}</ol> : <p className={tools.empty}>{careerQuery ? t.noResults : words.noYears}</p>}
        {matchingPartners.length > 12 && <nav className={tools.pages} aria-label={words.overview}>
          {[...(careerPage > 0 ? [careerPage - 1] : []), ...((careerPage + 1) * 12 < matchingPartners.length ? [careerPage + 1] : [])].map(p => <a data-career-page key={p} href={`${atlasHref(locale, { kind, id, year, selected }, trail)}&${new URLSearchParams({ careerQ: careerQuery, careerPage: String(p) })}#atlas-career`}>{p < careerPage ? `← ${words.previous}` : `${words.next} →`}</a>)}
        </nav>}
        <p className={kit.caption}>{words.overviewNote}</p>
      </Section></CareerState>}
      {discovery && discovery.years.length > 1 && <Section id="atlas-compare" title={t.machine}>
        <nav className={styles.pairs} aria-label={words.suggestions}>{suggestedComparisons(discovery, year).slice(0, 3).map(pair => <a key={pair.from} href={`/${locale}/time-machine?kind=${kind}&id=${id}&from=${pair.from}&to=${pair.to}`}><b>{pair.from} → {pair.to}</b><span>{pair.changed ? words.changed : words.adjacent}</span></a>)}</nav>
      </Section>}
      <Note label={words.sources}><p>{t.limitations} {t.lineageNote} {t.emptyNote}</p></Note>
    </div>
  );
}
