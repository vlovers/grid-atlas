import { Fragment } from 'react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { CircuitExperience, type CircuitLayout, type CircuitTechnicalEvent } from '@/components/circuit-experience';
import { CIRCUIT_ARTWORK } from '@/components/circuit-layout-registry';
import styles from '@/components/circuit/circuit.module.css';
import { LayoutCover } from '@/components/circuit/layout-cover';
import { RepeatWinners } from '@/components/circuit/winners';
import { circuitReadingModel, type CircuitRaceRecord } from '@/components/editorial/circuit-reader-model';
import { CircuitReviewedArticle } from '@/components/editorial/circuit-reviewed-article';
import { IdentityFacts, type IdentityDetails } from '@/components/identity-facts';
import { Section, Stats, kit } from '@/components/kit';
import { Outline, OutlineCredit, outlinePath } from '@/components/kit/outline';
import { SectionNav } from '@/components/kit/section-nav';
import { readCircuitPublication } from '@/components/media/circuit-publication';
import { MediaCollection } from '@/components/media/collection';
import { LicensedMedia } from '@/components/media/licensed-media';
import { selectMediaCollection } from '@/components/media/registry';
import SeoBreadcrumbs from '@/components/seo-breadcrumbs';
import { circuitName, countryName, decimal, longDate, personName, unit, raceTitle, sentences } from '@/content/names';
import { getData, getOptionalPublishedCircuitArticle } from '@/lib/api';
import { ShowAll } from '@/components/kit/show-all';
import { FRAMES } from '@/components/media/frames';
import { catalogueParams, pageHref, type CatalogueParams } from '@/lib/catalogue';
import { entitySeo } from '@/lib/entity-seo';
import { cornerBundleFor } from './circuit-corner-data';
import { CornerExplorer } from './circuit-corner-explorer';
import { cornerGuideFor } from './circuit-corner-model';
import { CircuitCornerGuide, legacyNamedCircuitIds } from './circuit-corner-guide';
import { circuitDossier } from './circuit-dossier-sections';
import type { DossierSource } from './circuit-dossiers/index';
import { AutomatedVerificationNote, CircuitBiography, CircuitMoments, hasPublicCircuitMoments } from './circuit-narrative';
import { circuitReaderDescription, isCircuitReaderBatch } from './circuit-reader-cohort';
import { CircuitResultStatistics } from './circuit-result-statistics';

const CIRCUIT_PAGE_SIZE = 25;
type Circuit = { id: string; name: string; external_id: string; races: number; first_season: number | null; last_season: number | null };
type Props = { circuit: Circuit; id: string; locale: string; query: CatalogueParams & { race?: string | string[] } };

const Sources = ({ sources, locale }: { sources: DossierSource[]; locale: 'uk' | 'en' }) => { const safe = sources.filter(s => s.url.startsWith('https://'));
  return safe.length ? <p className={styles.cite}>{locale === 'uk' ? 'Джерела' : 'Sources'}: {safe.map((s, i) => <span key={s.url}>{i > 0 && ', '}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.publisher}</a></span>)}</p> : null; };

/** One template for every circuit. What a circuit does not have yet is left out or named, never filled in. */
export async function CircuitProductionPage({ circuit, id, locale, query }: Props) {
  const t = await getTranslations('UI'), lang = locale === 'en' ? 'en' : 'uk', uk = lang === 'uk', { page, q } = catalogueParams(query), offset = (page - 1) * CIRCUIT_PAGE_SIZE;
  const [raw, identities, layouts, technicalEvents] = await Promise.all([
    getData<CircuitRaceRecord>(`/api/circuits/${id}/history`),
    getData<IdentityDetails>(`/api/circuits/${id}/identity`),
    getData<CircuitLayout>(`/api/circuits/${id}/layouts`),
    getData<CircuitTechnicalEvent>(`/api/circuits/${id}/technical-history`),
  ]);
  const recordReleases = [...new Set(technicalEvents.map(event => event.release_tag))].sort().join(', ');
  const provisional2026 = technicalEvents.some(event => event.season_year === 2026 && event.release_tag !== 'v2026.23.0');
  // Names a reader knows; ids, order and every recorded value stay as the archive has them.
  const people = (rows: CircuitRaceRecord['winners'] = []) => rows.map(w => ({ ...w, driver_name: personName({ name: w.driver_name, common_name: w.driver_common_name }, lang), constructor_name: w.constructor_common_name ?? w.constructor_name }));
  const history = raw.map(race => ({ ...race, official_name: race.race_name, winners: people(race.winners), pole_sitters: people(race.pole_sitters), fastest_lap_drivers: people(race.fastest_lap_drivers),
    race_name: raceTitle({ official_name: race.race_name, season_year: race.season_year, round: race.round, external_id: technicalEvents.find(event => event.race_id === race.race_id)?.external_race_id }, lang) }));
  const cohort = isCircuitReaderBatch(circuit.external_id);
  const reviewed = process.env.CIRCUIT_EDITORIAL_UI_ENABLED === '1' && cohort
    ? await getOptionalPublishedCircuitArticle(id, lang) : null;
  const publishedArticle = reviewed?.status === 'available' ? reviewed.value : null;
  const needle = q.toLocaleLowerCase(lang), filtered = history.filter((race, i) => !q || `${race.season_year} ${race.race_name} ${race.official_name} ${[...race.winners, ...raw[i].winners].map(winner => winner.driver_name).join(' ')}`.toLocaleLowerCase(lang).includes(needle));
  const visible = filtered.slice(offset, offset + CIRCUIT_PAGE_SIZE);
  const reading = circuitReadingModel(history, layouts, technicalEvents,
    query.race === undefined ? undefined : typeof query.race === 'string' ? query.race : 'invalid');
  const readerEvents = reading.records.flatMap(record => record.event ? [record.event] : []);
  const maxWins = reading.driverWins[0]?.count ?? 0, leaders = reading.driverWins.filter(driver => driver.count === maxWins).slice(0, 3);
  const { crumbs, description } = await entitySeo('circuits', id, locale), publication = await readCircuitPublication(circuit.external_id, layouts, readerEvents);
  const approvedPhoto = selectMediaCollection(publication, { type: 'circuit', id: circuit.external_id })[0], circuitPath = `/circuits/${id}`, gallery = publication.some(asset => asset.kind !== 'circuit-diagram' && asset.id !== approvedPhoto?.id);
  const cornerBundle = await cornerBundleFor(circuit.external_id), dossier = circuitDossier(circuit.external_id), name = circuitName({ ...circuit, common_name: String(identities[0]?.fields.common_name ?? '') || null }, lang);
  const cornerGuide = !cornerBundle && !cohort && (legacyNamedCircuitIds.includes(circuit.external_id) || Boolean(cornerGuideFor(circuit.external_id, layouts.map(layout => layout.external_layout_id))));
  const parts = dossier && !publishedArticle ? dossier.sections.filter(s => s.text[lang]?.trim()) : [], order = ['origins', 'formula1_history', 'historical_fact', 'legacy_present_day'];
  const moments = parts.filter(s => s.kind === 'defining_moment' && s.year).sort((a, b) => a.year! - b.year!), chapters = parts.filter(s => !moments.includes(s)).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const changes = dossier ? dossier.layout_timeline.filter(entry => entry.change[lang]?.trim()) : [], drawn = layouts.flatMap(l => { const d = outlinePath(l.external_layout_id), art = CIRCUIT_ARTWORK.get(l.external_layout_id); return d && art ? [{ layout_id: l.external_layout_id, d, source_url: art.source_url }] : []; });
  const least = reading.driverWins.filter(d => d.count > 2).length > 1 ? 3 : 2, repeat = reading.driverWins.filter(d => d.count >= least).length > 1, legacyMoments = !publishedArticle && !cohort && hasPublicCircuitMoments(circuit.external_id);
  const country = countryName(String(identities[0]?.fields.country ?? ''), lang);
  const intro = <div data-testid="editorial-hero"><p className={kit.kick}>{uk ? 'Траса' : 'Circuit'}{country && country !== name ? `, ${country}` : ''}</p><h1 className={kit.h1}>{name}</h1>{name !== circuit.name && <p className={kit.quiet} style={{ margin: '6px 0 0' }} lang="und">{circuit.name}</p>}
    <div className={kit.lead}>{chapters[0] && <p style={{ margin: '0 0 10px' }}>{sentences(chapters[0].text[lang], 1)}</p>}{leaders.length > 0 && <p data-testid="circuit-win-leader" style={{ margin: 0 }}>{uk ? 'Найбільше перемог у результатах F1DB' : 'Most wins in the F1DB results'}: {leaders.map((driver, index) => <Fragment key={driver.id}>{index > 0 && ', '}<Link className={kit.link} href={`/drivers/${driver.id}`}>{driver.name}</Link></Fragment>)}, {maxWins}.</p>}</div>
    <Stats testId="statistic-strip" items={[{ value: circuit.races, label: unit(circuit.races, lang, ['Гран-прі', 'Гран-прі', 'Гран-прі'], ['Grand Prix', 'Grands Prix']) }, { value: layouts.length, label: unit(layouts.length, lang, ['конфігурація', 'конфігурації', 'конфігурацій'], ['layout', 'layouts']) },
      ...(circuit.first_season ? [{ value: circuit.first_season, label: uk ? 'перша гонка' : 'first race' }] : [])]} /><div style={{ height: 18 }} /></div>;
  const releaseNote = <p className={kit.caption} data-testid="circuit-corner-status">{uk ? 'Описів поворотів для цієї траси ще немає: назви й номери не переносяться з іншої конфігурації без перевірених джерел.' : 'The corners of this circuit are not described yet: names and numbers are not carried over from another layout without checked sources.'}</p>;
  return <><SeoBreadcrumbs locale={locale} crumbs={crumbs.map((crumb, index) => index === crumbs.length - 1 ? { ...crumb, path: pageHref(circuitPath, page) } : crumb)} description={cohort ? circuitReaderDescription(circuit.name, locale) : description} /><div className={kit.page} data-testid="circuit-dossier">
    <section id="circuit-corners" tabIndex={-1} className={styles.cover} aria-label={name}>
      {cornerBundle ? <CornerExplorer bundle={cornerBundle} locale={lang} raceIds={new Set(history.map(race => race.race_id))} intro={intro} />
        : <LayoutCover locale={lang} intro={intro} name={name} credit={<OutlineCredit layouts={drawn.map(a => a.layout_id)} locale={lang} />} layouts={[...layouts].sort((a, b) => (b.last_recorded_year ?? 0) - (a.last_recorded_year ?? 0)).map(l => ({ id: l.external_layout_id, km: decimal(l.length_km, lang), turns: l.turns, first: l.first_recorded_year, last: l.last_recorded_year, d: outlinePath(l.external_layout_id), text: changes.find(c => c.layout_id === l.external_layout_id)?.change[lang] ?? null }))} />}
      {!cornerBundle && !cornerGuide && releaseNote}
    </section>
    {approvedPhoto && <div className={styles.photo}><LicensedMedia assets={publication} assetId={approvedPhoto.id} subject={{ type: 'circuit', id: circuit.external_id }} label={name} locale={lang} presentation="hero" ratio={FRAMES['circuit-cover']} sizes="100vw" /></div>}
    <SectionNav label={uk ? 'Розділи траси' : 'Circuit sections'} top={uk ? 'На початок сторінки' : 'Back to the top'} items={[
      ...(moments.length ? [{ id: 'circuit-memorable', label: uk ? 'Події' : 'Moments' }] : []), ...(repeat ? [{ id: 'circuit-winners', label: uk ? 'Переможці' : 'Winners' }] : []),
      ...(publishedArticle ? [{ id: 'circuit-reviewed-article', label: uk ? 'Стаття' : 'Article' }] : [{ id: 'circuit-biography', label: uk ? 'Історія' : 'History' }]),
      ...(cornerGuide ? [{ id: 'circuit-corner-names', label: uk ? 'Повороти' : 'Corners' }] : []), { id: 'circuit-layouts', label: uk ? 'Конфігурації' : 'Layouts' }, { id: 'circuit-statistics', label: uk ? 'Статистика' : 'Statistics' },
      ...(gallery ? [{ id: 'circuit-photos', label: uk ? 'Фотоархів' : 'Image archive' }] : []), { id: 'circuit-history', label: uk ? 'Усі Гран-прі' : 'All Grands Prix' }, { id: 'circuit-sources', label: uk ? 'Джерела' : 'Sources' }]} />
    {moments.length > 0 && <Section id="circuit-memorable" title={uk ? 'Гонки, які тут не забули' : 'Races remembered here'}><div className={styles.moments} data-lead={moments.length === 3 || undefined}>{moments.map(s => { const told = history.filter(r => r.season_year === s.year); return <article key={s.id} data-dossier-kind={s.kind}><b>{s.year}</b><h3>{s.title[lang]}</h3><p>{s.text[lang]}</p>
      {told.length === 1 && <p><Link className={kit.link} href={`/races/${told[0].race_id}`}>{told[0].race_name}</Link></p>}<Sources sources={s.sources} locale={lang} /></article>; })}</div></Section>}
    {repeat && <Section id="circuit-winners" title={least === 3 ? (uk ? 'Хто перемагав тут щонайменше тричі' : 'Who won here three times or more') : (uk ? 'Хто перемагав тут не раз' : 'Who won here more than once')}><RepeatWinners model={reading} locale={lang} least={least} /></Section>}
    {publishedArticle ? <CircuitReviewedArticle article={publishedArticle} locale={lang} /> : dossier ? <Section id="circuit-biography" testId="circuit-biography" title={uk ? 'Історія траси' : 'Circuit history'}>
      <div className={styles.two} data-one={!changes.length || undefined} data-testid="circuit-dossier-sections"><div className={styles.acc}>{chapters.map((s, i) => <details key={s.id} open={i === 0} data-dossier-kind={s.kind}><summary>{s.title[lang]}{s.year ? `, ${s.year}` : ''}</summary><div><p>{s.text[lang]}</p><Sources sources={s.sources} locale={lang} /></div></details>)}</div>
        {changes.length > 0 && <ShowAll total={changes.length} limit={4} more={uk ? `Показати всі зміни: ${changes.length}` : `Show all changes: ${changes.length}`} less={uk ? 'Згорнути' : 'Show fewer'}><ol data-items className={styles.changes} aria-label={uk ? 'Зміни конфігурацій' : 'Layout changes'}>{changes.map(c => <li key={c.layout_id}><Outline layout={c.layout_id} width={16} /><div><h3>{c.seasons.replace('-', '–').replace(/^(\d+)–\1$/, '$1')}</h3><p className={kit.quiet}>{[c.length_km && `${decimal(c.length_km, lang)} ${uk ? 'км' : 'km'}`, c.turns && (uk ? `поворотів: ${c.turns}` : `${c.turns} turns`)].filter(Boolean).join(', ')}</p><p>{c.change[lang]}</p><Sources sources={c.sources} locale={lang} /></div></li>)}</ol></ShowAll>}</div>
      {changes.some(c => outlinePath(c.layout_id)) && <p className={kit.caption}><OutlineCredit layouts={changes.map(c => c.layout_id)} locale={lang} /></p>}
      <AutomatedVerificationNote locale={lang} /></Section>
      : <section id="circuit-biography" tabIndex={-1} className={kit.section}><CircuitBiography circuitId={circuit.external_id} locale={lang} allowExpandedEdition={false} /></section>}
    {!publishedArticle && <p className={kit.caption} data-testid="circuit-article-status">
      {reviewed?.status === 'unavailable'
        ? (uk ? 'Редакційна стаття тимчасово недоступна. Архівні відомості можна дослідити нижче.' : 'The editorial article is temporarily unavailable. Explore the archive records below.')
        : dossier
          ? (uk ? 'Історичне досьє доступне після автоматизованої перевірки джерел і даних F1DB.' : 'The historical dossier is available following automated source and F1DB verification.')
          : (uk ? 'Опублікованої редакційної статті ще немає. Нижче наведено архівні відомості.' : 'A published editorial article is not available yet. Explore the archive records below.')}
    </p>}
    {!publishedArticle && !dossier && cohort && <section id="circuit-moments" tabIndex={-1} className={kit.section}><CircuitMoments circuitId={circuit.external_id} locale={lang} history={history} allowExpandedEdition={false} /></section>}
    {legacyMoments && <section id="circuit-moments" tabIndex={-1} className={kit.section}><CircuitMoments circuitId={circuit.external_id} locale={lang} history={history} /></section>}
    {!reading.records.length && <p data-testid="circuit-record-introduction">{uk ? 'Пов’язаних гонок в архіві немає. Гонки з’являться тут, коли джерело їх міститиме.' : 'No linked race records. Races will appear here when the source has them.'}</p>}
    {cornerGuide && <section id="circuit-corner-names" tabIndex={-1} className={kit.section}><CircuitCornerGuide circuitId={circuit.external_id} locale={lang} availableLayouts={layouts.map(layout => layout.external_layout_id)} /></section>}
    <section id="circuit-layouts" tabIndex={-1} className={kit.section}>
      {reading.unknownRace && <p role="status" data-testid="circuit-unknown-race">{uk ? 'Ця гонка не пов’язана з трасою в архіві. Оберіть подію з наведених записів.' : 'That race is not linked to this circuit in the archive. Choose an event from the records below.'} <Link href={circuitPath}>{uk ? 'Скинути вибір' : 'Reset selection'}</Link></p>}
      <CircuitExperience readerMode={cohort} archiveArtwork={drawn} key={reading.selected?.race.race_id ?? 'none'} layouts={layouts} events={readerEvents} locale={lang}
        initialRaceId={reading.selected?.event?.race_id ?? 'unavailable'} approvedDiagrams={publication.filter(asset => asset.kind === 'circuit-diagram' &&
          asset.layout?.id === reading.selected?.layout?.external_layout_id && asset.layout!.race_ids.includes(reading.selected?.event?.external_race_id ?? ''))} />
    </section>
    <div className={`${kit.section} ${styles.statistics}`}><CircuitResultStatistics model={reading} locale={lang} /></div>
    {gallery && <section id="circuit-photos" tabIndex={-1} className={kit.section} aria-label={uk ? 'Фотоархів траси' : 'Circuit image archive'}>
      <MediaCollection exclude={new Set(approvedPhoto ? [approvedPhoto.id] : [])} assets={publication} subject={{ type: 'circuit', id: circuit.external_id }} label={name} locale={lang} />
    </section>}
    <Section id="circuit-history" title={uk ? 'Усі Гран-прі' : 'All Grands Prix'} note={<span role="status">{uk ? 'Знайдено гонок' : 'Races found'}: {filtered.length}</span>}>
      <form action={`/${locale}${circuitPath}#circuit-history`} role="search">
        <label className={styles.label} htmlFor="circuit-race-query">{uk ? 'Рік, назва гонки або переможець' : 'Year, race name or winner'}</label>
        <div className={styles.search}><input id="circuit-race-query" name="q" type="search" defaultValue={q} maxLength={100} /><button type="submit">{t('search')}</button></div>{q && <a className={kit.link} href={`/${locale}${circuitPath}#circuit-history`}>{t('resetSearch')}</a>}
      </form>
      {visible.length ? <ShowAll total={visible.length} limit={12} phone={8} more={uk ? `Показати всі гонки на сторінці: ${visible.length}` : `Show every race on this page: ${visible.length}`} less={uk ? 'Згорнути' : 'Show fewer'}><table className={kit.rows} data-testid="circuit-history-table"><thead><tr><th scope="col">{t('season')}</th><th scope="col" data-l>{t('grandsPrix')}</th><th scope="col" data-l>{uk ? 'Переможці' : 'Winners'}</th><th scope="col" data-l data-wide>{uk ? 'Дата' : 'Date'}</th></tr></thead>
        <tbody>{visible.map(race => <tr key={race.race_id}><th scope="row"><Link href={`/seasons/${race.season_year}`}>{race.season_year}</Link></th><td data-l><Link href={`/races/${race.race_id}`} title={race.official_name}>{race.race_name.replace(` ${race.season_year}`, '').replace(`${race.season_year} `, '')}</Link></td>
          <td data-l>{race.winners.length ? race.winners.map(winner => <div key={`${winner.driver_id}:${winner.constructor_id}`}><Link href={`/drivers/${winner.driver_id}`}>{winner.driver_name}</Link>, <Link className={kit.quiet} href={`/constructors/${winner.constructor_id}`}>{winner.constructor_name}</Link></div>) : '—'}</td><td data-l data-wide>{longDate(race.race_date, lang) ?? '—'}</td></tr>)}</tbody></table></ShowAll> : <p>{q ? t('noMatches') : t('noCircuitRaces')}</p>}
      <nav className={styles.pages} aria-label={t('circuitPages')}>
        {page > 1 && <a className={kit.go} href={`/${locale}${pageHref(circuitPath, page - 1, q)}#circuit-history`}>← {t('previous')}</a>}
        {offset + CIRCUIT_PAGE_SIZE < filtered.length && <a className={kit.go} href={`/${locale}${pageHref(circuitPath, page + 1, q)}#circuit-history`}>{t('next')} →</a>}
      </nav>
    </Section>
    <section id="circuit-sources" tabIndex={-1} aria-labelledby="circuit-sources-title" className={kit.section}>
      <h2 id="circuit-sources-title" className={kit.title2}>{uk ? 'Звідки починається розповідь' : 'Where the story starts'}</h2>
      <p data-testid="circuit-source-release">{uk ? `Параметри гонок — із випусків F1DB: ${recordReleases || 'версію не надано'}. Вони не підтверджують причини подій, назви поворотів або точну геометрію. Спільні автомобілі можуть мати кількох переможців; відсутній запис не доводить, що гонки не було.` : `Race measurements follow imported F1DB releases: ${recordReleases || 'version unavailable'}. They do not establish causes, corner names or exact geometry. Shared drives may have several winning drivers; a missing record does not prove that a race never happened.`}{provisional2026 && (uk ? ' Дані за 2026 рік попередні.' : ' The 2026 records remain provisional.')}</p>
      <p>{uk ? 'Схеми й фотографії потребують окремої перевірки прав; наявність файлу або ліцензійної позначки не є таким схваленням. Джерела редакційних тверджень наведено біля самих тверджень, коли статтю опубліковано.' : 'Diagrams and photographs require individual rights approval; an available file or a license label does not grant that approval. Published editorial claims carry their own source links alongside the text.'}</p>
      <Link href="/sources">{t('sourcesTitle')} ↗</Link>
      {identities[0] && <IdentityFacts identity={identities[0]} locale={lang} />}
      <details data-testid="circuit-evidence-gaps"><summary>{uk ? 'Відомості, що потребують додаткових джерел' : 'Facts requiring additional sources'}</summary>
        <p>{uk ? 'Дата відкриття та сучасний стан траси не вказані в імпортованому записі F1DB. Остання гонка в архіві не означає закриття траси або її остаточний вихід із Формули-1.' : 'Opening date and present-day circuit status are not supplied by the imported F1DB record. The last archived race does not establish closure or a final departure from Formula 1.'}</p>
        <p>{uk ? 'Кількість секторів, ширина траси, перепад висот, найдовша пряма, зони гальмування й місця для обгонів не встановлені для кожної історичної конфігурації. Без джерела для конкретної епохи ці дані залишаються невідомими.' : 'Sector counts, track width, elevation change, longest straight, braking zones and overtaking locations are not established for every historic layout. These details remain unknown without evidence for the specific period.'}</p>
      </details>
    </section>
  </div></>;
}
