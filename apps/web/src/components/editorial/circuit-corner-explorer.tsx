import { CIRCUIT_ARTWORK } from '@/components/circuit-layout-registry';
import { getOptionalArchiveData, type Driver } from '@/lib/api';
import type { CornerBundle } from './circuit-corner-bundle';
import { CornerMap, type CornerView } from './circuit-corner-map';
import styles from './circuit-corner-map.module.css';

const publisher = (url: string) => new URL(url).hostname.replace(/^www\./, '');

/** The corners of a circuit by historical layout. Text comes only from a bundle whose digest was checked. */
export async function CornerExplorer({ bundle, locale, raceIds }: { bundle: CornerBundle; locale: 'en' | 'uk'; raceIds: ReadonlySet<string> }) {
  const uk = locale === 'uk';
  const drivers = [...new Set(bundle.layouts.flatMap(l => l.corners.flatMap(c => c.parts.flatMap(x => x.links[locale].map(m => m.driver)))))];
  const found = await Promise.all(drivers.map(async id => {
    const answer = await getOptionalArchiveData<Driver>(`/api/drivers?q=${encodeURIComponent(id)}&limit=5`);
    const row = answer.status === 'available' ? answer.value.find(d => d.external_id === id) : undefined;
    return row ? [[id, `/drivers/${row.id}`] as const] : [];
  }));
  const address = new Map(found.flat());
  const layouts: CornerView[] = bundle.layouts.map(layout => {
    const artwork = CIRCUIT_ARTWORK.get(layout.id);
    return { id: layout.id, km: layout.km, first: layout.first, last: layout.last, numbering: layout.numbering,
      artwork: artwork ? { path: artwork.path, author: artwork.author, source: artwork.source_url } : null,
      corners: layout.corners.map(c => ({ key: c.key, name: c.name?.[locale] ?? null, place: c.place?.[locale] ?? null, original: c.name && c.name.en !== c.name[locale] ? c.name.en : null,
        aliases: c.aliases, numbers: c.numbers, points: c.points, labels: c.labels,
        parts: c.parts.map(x => ({ body: x[locale], links: x.links[locale].flatMap(m => { const href = address.get(m.driver); return href ? [{ text: m.text, href }] : []; }),
          race: x.race && raceIds.has(x.race.page) ? { href: `/races/${x.race.page}`, year: x.race.year } : null, event: Boolean(x.race) })),
        sources: c.sources.map(url => ({ url, label: publisher(url) })) })) };
  });
  return <div className={styles.section} data-testid="corner-explorer">
    <h2 id="corner-guide-title">{uk ? 'Поворот за поворотом' : 'Corner by corner'}</h2>
    <p className={styles.intro}>{uk ? 'Оберіть конфігурацію та натисніть на поворот на карті або в переліку.' : 'Choose a layout, then press a corner on the map or in the list.'}</p>
    <CornerMap layouts={layouts} locale={locale} />
    <p className={styles.note}>{uk
      ? `Текст написано й перевірено за джерелами за участю ШІ; конфігурації звірено з F1DB ${bundle.dataset_release}. Номери показано лише там, де є датована схема з нумерацією саме цієї конфігурації.`
      : `Written and checked against its sources with AI assistance; layouts compared with F1DB ${bundle.dataset_release}. Numbers appear only where a dated numbered map of that very layout exists.`}</p>
  </div>;
}
