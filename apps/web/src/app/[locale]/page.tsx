import { getLocale, getTranslations } from 'next-intl/server';
import { getData, type Driver, type Season, type CatalogueEntity } from '@/lib/api';
import { routeMetadata, withSocial } from '@/lib/seo';
import { atlasCopy } from '@/components/atlas/copy';
import { featuredIdentities } from '@/components/atlas/discovery-model';
import { ConnectionPreview } from '@/components/atlas/connection-preview';
import { ComparisonLauncher } from '@/components/atlas/comparison-launcher';
import { SeasonBrowser } from '@/components/atlas/season-browser';
import { storyCopy } from '@/components/stories/copy';
import { openingRecord, sharedSeason } from '@/components/stories/story-model';
import type { DriverCareer, DriverSeason } from '@/components/driver/showcase-model';
import { selectCircuitCoverArtwork } from '@/components/circuit-layout-registry';
import { StoryRail } from '@/components/stories/story-rail';
import { SourceAttribution } from '@/components/editorial/primitives';
import { editorialCopy } from '@/components/editorial/copy';
import { CIRCUIT_ARTWORK } from '@/components/circuit-layout-registry';
import type { CircuitTechnicalEvent } from '@/components/circuit-experience';
import { teamStyle } from '@/lib/team-colors';
import styles from './home.module.css';

export const dynamic = 'force-dynamic';
export const generateMetadata = async () => {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: 'UI' });
  return withSocial(locale, '/', { ...routeMetadata(locale, '/'), title: { absolute: t('metadataTitle') }, description: t('metadataDescription') });
};

export default async function Home() {
  const locale = await getLocale() as 'uk' | 'en';
  const t = atlasCopy[locale]; const s = storyCopy[locale]; const e = editorialCopy[locale];
  const names = ['ayrton-senna', 'juan-manuel-fangio', 'lewis-hamilton'];
  const circuitNames = ['monaco', 'spa-francorchamps', 'suzuka'];
  // All discovery is bounded and canonical identities are resolved per import.
  const [seasons, fallback, matches, circuitMatches, circuitFallback, pairedMatches] = await Promise.all([
    getData<Season>('/api/seasons'), getData<Driver>('/api/drivers?limit=3'),
    Promise.all(names.map(name => getData<Driver>(`/api/drivers?q=${name}&limit=10`))),
    Promise.all(circuitNames.map(name => getData<CatalogueEntity>(`/api/circuits?q=${name}&limit=5`))),
    getData<CatalogueEntity>('/api/circuits?limit=3'), getData<Driver>('/api/drivers?q=alain-prost&limit=5'),
  ]);
  const identities = featuredIdentities(matches.map((rows, i) => rows.find(d => d.external_id === names[i])), fallback);
  const load = async (driver: Driver) => {
    const [careers, years] = await Promise.all([getData<DriverCareer>(`/api/drivers/${driver.id}/career?locale=${locale}`), getData<DriverSeason>(`/api/drivers/${driver.id}/seasons`)]);
    return { driver, career: careers[0], years };
  };
  const pairedIdentity = pairedMatches.find(d => d.external_id === 'alain-prost');
  const [featured, paired] = await Promise.all([Promise.all(identities.map(load)), pairedIdentity ? load(pairedIdentity) : null]);
  const circuits = featuredIdentities(circuitMatches.map((rows, i) => rows.find(c => c.external_id === circuitNames[i])), circuitFallback);
  // Only display an SVG if the archived circuit API confirms its exact layout identity.
  const circuitArtworks = await Promise.all(circuits.map(async circuit => {
    const layouts = await getData<{ external_layout_id: string; effective: boolean }>(`/api/circuits/${circuit.id}/layouts`);
    return selectCircuitCoverArtwork(layouts);
  }));
  const constructorNames = ['mclaren', 'ferrari', 'williams'];
  const [constructorMatches, constructorFallback] = await Promise.all([
    Promise.all(constructorNames.map(name => getData<CatalogueEntity>(`/api/constructors?q=${name}&limit=5`))),
    getData<CatalogueEntity>('/api/constructors?limit=3'),
  ]);
  const constructorIdentities = featuredIdentities(constructorMatches.map((rows, i) => rows.find(c => c.external_id === constructorNames[i])), constructorFallback);
  const [constructorsA, constructorsB] = await Promise.all([getData<CatalogueEntity>('/api/constructors?limit=100&offset=0'), getData<CatalogueEntity>('/api/constructors?limit=100&offset=100')]);
  const constructorTotal = constructorsA.length + constructorsB.length;
  const constructors = await Promise.all(constructorIdentities.map(async constructor => ({ constructor,
    career: (await getData<DriverCareer>(`/api/constructors/${constructor.id}/career?locale=${locale}`))[0] ?? null,
  })));
  const focus = featured[0];
  const years = [...new Set(focus?.years.map(row => row.year) ?? [])].sort((a, b) => a - b);
  const associations = [...new Map((focus?.career?.participation ?? []).map(row => [row.related_id, row])).values()];
  const moments = featured.flatMap(item => { const moment = openingRecord(item.career); return moment ? [{ ...item, moment }] : []; });
  const cover = moments[0];
  const pairYear = focus && paired ? sharedSeason(focus.years, paired.years) : null;
  const path = (value: string) => `/${locale}${value}`;
  const L = (en: string, uk: string) => locale === 'uk' ? uk : en;
  const num = (n: number) => new Intl.NumberFormat(locale).format(n);
  const coverEvents = cover?.moment.race.circuit_id ? await getData<CircuitTechnicalEvent>(`/api/circuits/${cover.moment.race.circuit_id}/technical-history`) : [];
  const coverLayout = coverEvents.find(event => event.race_id === cover?.moment.race.id)?.external_layout_id;
  const coverArtwork = coverLayout ? CIRCUIT_ARTWORK.get(coverLayout) : undefined;
  const range = (first: number | null | undefined, last: number | null | undefined) => first == null ? '—' : first === last ? String(first) : `${first}—${last}`;
  const latest = seasons.length ? Math.max(...seasons.map(row => row.year)) : null;
  const earliest = seasons.length ? Math.min(...seasons.map(row => row.year)) : null;
  const entries = [
    { href: '/drivers', n: '01', title: e.drivers, text: L('Every driver in the archive, with their races, results and careers.', 'Кожен пілот архіву: гонки, результати та кар’єра.') },
    { href: '/constructors', n: '02', title: e.constructors, text: L('The teams that built Formula 1, across generations.', 'Команди, що збудували Формулу 1, крізь покоління.') },
    { href: '/circuits', n: '03', title: L('Circuits', 'Траси'), text: L('Grand Prix circuits, past and present, with recorded layouts.', 'Траси Гран-прі, минулі й чинні, із зафіксованими конфігураціями.') },
    { href: '/seasons', n: '04', title: L('Seasons', 'Сезони'), text: L('Complete season records from the first world championship.', 'Повні записи сезонів від першого чемпіонату світу.') },
  ];
  return <div className={styles.home} data-testid="atlas-home">
    <section className={styles.hero} aria-label={e.edition} data-testid="editorial-hero">
      <div className={styles.heroCopy}>
        <p className={styles.kicker}>{e.edition}</p>
        <h1>{e.homeTitle}</h1>
        <p className={styles.lead}>{e.homeLead}</p>
        <div className={styles.actions}>
          <a className={styles.primary} href={path('/drivers')}>{L('Explore the archive', 'Дослідити архів')} →</a>
          <a href={cover ? path(`/races/${cover.moment.race.id}`) : '#atlas-seasons'}>{cover ? s.start : t.start}</a>
        </div>
        <form className={styles.find} action={path('/drivers')} role="search"><label htmlFor="home-search">{t.search}</label><div><input id="home-search" name="q" type="search" maxLength={100} placeholder={t.placeholder} /><button type="submit">{t.searchAction}</button></div></form>
      </div>
      {cover ? <aside className={styles.record} aria-label={s.firstWin} data-testid="home-race-cover">
        <p className={styles.kicker}>{cover.career?.milestones.first_win ? s.firstWin : s.firstRace} · {cover.driver.name}</p>
        <p className={styles.recordYear}>{cover.moment.race.year}</p>
        <h2><a href={path(`/races/${cover.moment.race.id}`)}>{cover.moment.race.name}</a></h2>
        <dl><div><dt>{L('Date', 'Дата')}</dt><dd>{cover.moment.race.date ?? '—'}</dd></div><div><dt>{L('Result', 'Результат')}</dt><dd>{cover.moment.results.map(row => row.position_text).join(' / ') || '—'}</dd></div></dl>
        <a href={path(`/drivers/${cover.driver.id}`)}>{e.openDossier} →</a>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {coverArtwork && <img className={styles.recordTrack} src={coverArtwork.path} alt="" width={500} height={500} />}
      </aside> : <div className={styles.recordEmpty}>{L('Archive', 'Архів')}</div>}
    </section>

    <dl className={styles.stats} data-testid="statistic-strip">
      <div><dd>{num(seasons.length)}</dd><dt>{t.seasons}</dt></div>
      <div><dd>{earliest ?? '—'}–{latest ?? '—'}</dd><dt>{L('Period covered', 'Охоплений період')}</dt></div>
      <div><dd>{num(constructorTotal)}</dd><dt>{e.constructors}</dt></div>
      <div><dd>F1DB</dd><dt>{focus?.career?.observations[0]?.release_tag ?? L('Pinned release', 'Зафіксований випуск')}</dt></div>
    </dl>

    <nav className={styles.entries} aria-label={e.contents}>{entries.map(entry => <a key={entry.href} href={path(entry.href)}>
      <span className={styles.entryNo}>{entry.n}</span><strong>{entry.title}</strong><span>{entry.text}</span><span className={styles.arrow} aria-hidden="true">→</span></a>)}</nav>

    <section className={styles.section} aria-labelledby="home-moments-title" data-testid="featured-stories">
      <header className={styles.sectionHead}><h2 id="home-moments-title">{L('From the archive', 'З архіву')}</h2><p>{s.momentNote}</p><a href={path('/stories')}>{L('View all stories', 'Усі історії')} →</a></header>
      {moments.length ? <StoryRail label={s.moments} locale={locale}>{moments.map(({ driver, career, moment }) => <a className={styles.storyCard} key={driver.id} href={path(`/races/${moment.race.id}`)}>
        <span className={styles.storyYear}>{moment.race.year}</span>
        <span className={styles.storyBody}><span className={styles.kickerSm}>{career?.milestones.first_win ? s.firstWin : s.firstRace}</span><strong>{moment.race.name}</strong><span>{driver.name}</span></span>
        <span className={styles.arrow} aria-hidden="true">→</span></a>)}</StoryRail> : <p className={styles.note}>{s.noMoments}</p>}
    </section>

    <div className={styles.columns}>
      <section aria-labelledby="home-drivers-title">
        <header className={styles.sectionHead}><h2 id="home-drivers-title">{e.peopleTitle}</h2><a href={path('/drivers')}>{e.allDrivers} →</a></header>
        <ul className={styles.list}>{featured.map(({ driver, career }) => <li key={driver.id}><a href={path(`/drivers/${driver.id}`)}>
          <strong>{driver.name}</strong><span>{range(career?.summary.first_season, career?.summary.last_season)}</span>
          <span>{career ? num(career.summary.winning_races) : '—'} <small>{t.winningRaces}</small></span></a></li>)}</ul>
        {!featured.length && <p className={styles.note}>{t.noDrivers}</p>}
      </section>
      <section aria-labelledby="home-constructors-title" data-testid="featured-constructors">
        <header className={styles.sectionHead}><h2 id="home-constructors-title">{e.machinesTitle}</h2><a href={path('/constructors')}>{e.allConstructors} →</a></header>
        <ul className={styles.list}>{constructors.map(({ constructor, career }) => <li key={constructor.id} className="team-context" style={teamStyle(constructor.external_id)}><a className={styles.team} href={path(`/constructors/${constructor.id}`)}>
          <strong>{constructor.name}</strong><span>{range(career?.summary.first_season, career?.summary.last_season)}</span>
          <span>{career ? num(career.summary.winning_races) : '—'} <small>{t.winningRaces}</small></span></a></li>)}</ul>
      </section>
    </div>

    <section id="atlas-seasons" className={styles.section} aria-labelledby="home-seasons-title" data-story-reveal>
      <header className={styles.sectionHead}><h2 id="home-seasons-title">{s.erasTitle}</h2><p>{s.erasNote}</p><a href={path('/seasons')}>{t.allSeasons} →</a></header>
      <div className={styles.era}><SeasonBrowser seasons={seasons} locale={locale} /></div>
    </section>

    <section className={styles.section} aria-labelledby="home-circuits-title">
      <header className={styles.sectionHead}><h2 id="home-circuits-title">{s.circuitsTitle}</h2><p>{s.circuitsNote}</p><a href={path('/circuits')}>{L('All circuits', 'Усі траси')} →</a></header>
      <StoryRail label={s.circuitsTitle} locale={locale}>{circuits.map((circuit, index) => <a className={styles.circuitCard} key={circuit.id} href={path(`/circuits/${circuit.id}`)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {circuitArtworks[index] ? <img src={circuitArtworks[index].path} width={500} height={500} loading="lazy" alt={locale === 'uk' ? `Контур конфігурації ${circuitArtworks[index].layout_id} траси ${circuit.name}` : `Layout ${circuitArtworks[index].layout_id} outline of ${circuit.name}`} /> : <span className={styles.noLayout} aria-hidden="true" />}
        <strong>{circuit.name}</strong><span>{circuit.external_id}</span></a>)}</StoryRail>
    </section>

    <section className={styles.tools} aria-labelledby="home-tools-title">
      <h2 id="home-tools-title" className="sr-only">{L('Tools', 'Інструменти')}</h2>
      <div className={styles.tool} aria-labelledby="home-machine-title"><h3 id="home-machine-title">{s.machineTitle}</h3><p className={styles.note}>{s.machineNote}</p>
        {focus && years.length > 1 ? <ComparisonLauncher id={focus.driver.id} name={focus.driver.name} years={years} locale={locale} /> : <a className={styles.textLink} href={path('/drivers')}>{t.allDrivers} →</a>}</div>
      <div className={styles.tool} aria-labelledby="home-explorer-title"><h3 id="home-explorer-title">{e.connectionsTitle}</h3><p className={styles.note}>{e.connectionsNote}</p>
        {focus && associations.length > 0 ? <ConnectionPreview id={focus.driver.id} name={focus.driver.name} rows={associations} locale={locale} /> : <p>{t.noConnections}</p>}
        <a className={styles.textLink} href={focus && years.length ? path(`/explorer/drivers/${focus.driver.id}?year=${years[0]}`) : path('/drivers')}>{focus && years.length ? t.graph : t.allDrivers} →</a></div>
    </section>
    {pairYear && focus && paired && <section className={styles.perspectives} data-testid="season-perspectives" aria-labelledby="home-pair-title">
      <h2 id="home-pair-title">{s.narrativeTitle.replace('\n', ' ')}</h2><p>{s.narrativeNote}</p>
      <div>{[focus, paired].map(item => <a key={item.driver.id} href={path(`/explorer/drivers/${item.driver.id}?year=${pairYear}`)}>{item.driver.name} · {pairYear} →</a>)}</div>
    </section>}
    <SourceAttribution locale={locale}>{focus?.career?.observations[0]?.release_tag ? `F1DB / ${focus.career.observations[0].release_tag}` : 'GRID ATLAS / F1DB'}</SourceAttribution>
  </div>;
}
