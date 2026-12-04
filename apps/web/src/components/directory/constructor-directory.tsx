import { getLocale } from 'next-intl/server';
import { getPathname } from '@/i18n/navigation';
import { getData, type CatalogueEntity, type Season } from '@/lib/api';
import { catalogueParams, PAGE_SIZE, type CatalogueParams } from '@/lib/catalogue';
import { teamStyle } from '@/lib/team-colors';
import { approvedImage } from '@/components/media/approved-image';
import { SourceAttribution } from '@/components/editorial/primitives';
import styles from './constructor-directory.module.css';

type Params = CatalogueParams & { scope?: string | string[]; sort?: string | string[] };
const SORTS = ['name', 'wins', 'titles', 'races', 'first'] as const;
type Sort = typeof SORTS[number];

const text = {
  en: { index: 'Grid Atlas', title: 'Constructors', lead: 'The teams that built Formula 1, with their recorded results.', constructors: 'Constructors', active: 'Active', wins: 'Wins', titles: 'Titles', races: 'Races',
    period: 'Period', name: 'Constructor', all: 'All', historic: 'Historic', sort: 'Sort', search: 'Search', placeholder: 'Name or F1DB identifier', byName: 'Name', byFirst: 'First season', present: 'present',
    featured: 'Featured constructor', read: 'Open the dossier', status: (n: number, page: number) => `${n} constructors · page ${page}`, none: 'No constructors match.', prev: 'Previous', next: 'Next', activeNote: (y: number) => `Active = recorded in ${y}.`,
    noPhoto: 'No licensed photograph published yet', reset: 'Reset', first: 'First season', aria: 'Constructor directory' },
  uk: { index: 'Grid Atlas', title: 'Команди', lead: 'Команди, що збудували Формулу 1, та їхні зафіксовані результати.', constructors: 'Команди', active: 'Чинні', wins: 'Перемоги', titles: 'Титули', races: 'Гонки',
    period: 'Період', name: 'Команда', all: 'Усі', historic: 'Історичні', sort: 'Сортування', search: 'Шукати', placeholder: 'Назва або ідентифікатор F1DB', byName: 'Назвою', byFirst: 'Першим сезоном', present: 'нині',
    featured: 'Обрана команда', read: 'Відкрити досьє', status: (n: number, page: number) => `${n} команд · сторінка ${page}`, none: 'Команд не знайдено.', prev: 'Назад', next: 'Далі', activeNote: (y: number) => `Чинні = зафіксовані у ${y}.`,
    noPhoto: 'Ліцензованої фотографії ще не опубліковано', reset: 'Скинути', first: 'Перший сезон', aria: 'Каталог команд' },
};

const initials = (name: string) => name.replace(/\b(scuderia|team|racing|f1|grand prix|engineering|motor|motors|cars|automobiles)\b/gi, '').split(/[\s-]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || name.slice(0, 2).toUpperCase();

export default async function ConstructorDirectory({ searchParams }: { searchParams: Promise<Params> }) {
  const locale = await getLocale() as 'uk' | 'en';
  const t = text[locale];
  const raw = await searchParams;
  const { page, q } = catalogueParams(raw);
  const scope = raw.scope === 'active' || raw.scope === 'historic' ? raw.scope : 'all';
  const sort: Sort = SORTS.find(value => value === raw.sort) ?? 'name';
  const [first, second, seasons] = await Promise.all([
    getData<CatalogueEntity>('/api/constructors?limit=100&offset=0'), getData<CatalogueEntity>('/api/constructors?limit=100&offset=100'), getData<Season>('/api/seasons'),
  ]);
  const all = [...first, ...second];
  const latest = seasons.length ? Math.max(...seasons.map(season => season.year)) : null;
  const isActive = (row: CatalogueEntity) => latest !== null && row.last_season === latest;
  const num = (n: number) => new Intl.NumberFormat(locale).format(n);
  const needle = q.toLowerCase();
  const rows = all.filter(row => (scope === 'all' || (scope === 'active') === isActive(row)) && (!needle || row.name.toLowerCase().includes(needle) || row.external_id.includes(needle)));
  const compare: Record<Sort, (a: CatalogueEntity, b: CatalogueEntity) => number> = {
    name: (a, b) => a.name.localeCompare(b.name, locale), wins: (a, b) => (b.wins ?? 0) - (a.wins ?? 0), titles: (a, b) => (b.titles ?? 0) - (a.titles ?? 0),
    races: (a, b) => (b.races ?? 0) - (a.races ?? 0), first: (a, b) => (a.first_season ?? 9999) - (b.first_season ?? 9999),
  };
  rows.sort((a, b) => compare[sort](a, b) || a.name.localeCompare(b.name, locale));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const stats = [[t.constructors, all.length], [t.active, all.filter(isActive).length], [t.wins, all.reduce((sum, row) => sum + (row.wins ?? 0), 0)], [t.titles, all.reduce((sum, row) => sum + (row.titles ?? 0), 0)]] as const;
  const feature = all.find(row => row.external_id === 'ferrari') ?? all[0];
  const photo = feature ? approvedImage({ type: 'constructor', id: feature.external_id }, locale) : null;
  const href = (changes: Record<string, string | number>) => {
    const query = new URLSearchParams(); const next: Record<string, string | number> = { q, scope, sort, page: 1, ...changes };
    for (const [key, value] of Object.entries(next)) if (value && !(key === 'scope' && value === 'all') && !(key === 'sort' && value === 'name') && !(key === 'page' && value === 1)) query.set(key, String(value));
    return `${getPathname({ locale, href: '/constructors' })}${query.size ? `?${query}` : ''}`;
  };
  const period = (row: CatalogueEntity) => row.first_season == null ? '—' : `${row.first_season}–${isActive(row) ? t.present : row.last_season === row.first_season ? '' : row.last_season ?? ''}`.replace(/–$/, '');
  return <section className={`page ${styles.directory}`} data-testid="constructors-catalogue" aria-label={t.aria}>
    <header className={styles.header} data-testid="editorial-hero">
      <div><p className={styles.crumb}>{t.index} / <span>{t.title}</span></p><h1>{t.title}</h1><p className={styles.lead}>{t.lead}</p></div>
      <dl className={styles.stats} data-testid="statistic-strip">{stats.map(([label, value]) => <div key={label}><dd>{num(value)}</dd><dt>{label}</dt></div>)}</dl>
    </header>
    {feature && <article className={`${styles.feature} team-context`} style={teamStyle(feature.external_id)} data-testid="featured-constructor">
      <div className={styles.featureCopy}>
        <p className={styles.kicker}>{t.featured}</p><h2>{feature.name}</h2>
        <p className={styles.featureFacts}>{period(feature)} · {num(feature.wins ?? 0)} {t.wins.toLowerCase()}{feature.titles ? ` · ${num(feature.titles)} ${t.titles.toLowerCase()}` : ''}</p>
        <a href={getPathname({ locale, href: `/constructors/${feature.id}` })}>{t.read} →</a>
      </div>
      <div className={styles.featureMedia}>{photo
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} loading="eager" />
        : <div className={styles.monogram} role="img" aria-label={`${feature.name}: ${t.noPhoto}`}><span aria-hidden="true">{initials(feature.name)}</span><small>{t.noPhoto}</small></div>}</div>
    </article>}
    <div className={styles.controls}>
      <nav className={styles.scopes} aria-label={t.constructors}>
        {([['all', t.all, all.length], ['active', t.active, all.filter(isActive).length], ['historic', t.historic, all.length - all.filter(isActive).length]] as const).map(([key, label, count]) =>
          <a key={key} href={href({ scope: key })} aria-current={scope === key ? 'true' : undefined}>{label} <span>{num(count)}</span></a>)}
      </nav>
      <form className={`catalogue-search ${styles.search}`} action={getPathname({ locale, href: '/constructors' })} role="search">
        {scope !== 'all' && <input type="hidden" name="scope" value={scope} />}
        <label htmlFor="catalogue-query" className="sr-only">{t.search}</label>
        <input id="catalogue-query" name="q" type="search" defaultValue={q} maxLength={100} placeholder={t.placeholder} />
        <label htmlFor="catalogue-sort">{t.sort}</label>
        <select id="catalogue-sort" name="sort" defaultValue={sort}>{SORTS.map(value => <option key={value} value={value}>{{ name: t.byName, wins: t.wins, titles: t.titles, races: t.races, first: t.byFirst }[value]}</option>)}</select>
        <button className="primary" type="submit">{t.search}</button>{q && <a className="secondary" href={href({ q: '' })}>{t.reset}</a>}
      </form>
    </div>
    <p role="status" className={styles.status}>{t.status(rows.length, page)}{latest ? ` · ${t.activeNote(latest)}` : ''}</p>
    <div className={styles.table}>
      <div className={styles.head} aria-hidden="true"><span>{t.name}</span><span>{t.period}</span><span className={styles.num}>{t.races}</span><span className={styles.num}>{t.wins}</span><span className={styles.num}>{t.titles}</span><span aria-hidden="true" /></div>
      <div className="driver-grid">{shown.map(row => {
        const img = approvedImage({ type: 'constructor', id: row.external_id }, locale);
        return <a key={row.id} className={`driver team-context ${styles.row}`} style={teamStyle(row.external_id)} href={getPathname({ locale, href: `/constructors/${row.id}` })}>
          <span className={styles.identity}>{img
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={img.src} alt={img.alt} width={56} height={40} loading="lazy" />
            : <span className={styles.tile} aria-hidden="true">{initials(row.name)}</span>}<span><strong>{row.name}</strong><small>{row.external_id}</small></span></span>
          <span className={styles.period}>{period(row)}</span>
          <span className={styles.num}>{num(row.races ?? 0)}</span><span className={styles.num}>{num(row.wins ?? 0)}</span><span className={styles.num}>{row.titles ? num(row.titles) : '—'}</span>
          <span aria-hidden="true" className={styles.chevron}>›</span></a>;
      })}</div>
      {!shown.length && <p className={styles.empty}>{t.none}</p>}
    </div>
    <nav className={styles.pages} aria-label={t.constructors}>{page > 1 && <a href={href({ page: page - 1 })}>← {t.prev}</a>}{rows.length > page * PAGE_SIZE && <a href={href({ page: page + 1 })}>{t.next} →</a>}</nav>
    <SourceAttribution locale={locale} />
  </section>;
}
