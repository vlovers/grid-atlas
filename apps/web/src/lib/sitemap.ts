import { publishedMedia } from '../components/media/library.ts';
import { releasePilot } from '../components/stories/release-model.ts';
type Row = { external_id?: unknown; source_slug?: unknown; id?: unknown; year?: unknown; entity_type?: unknown; subject_id?: unknown; object_id?: unknown };
type Read = (path: string) => Promise<Row[]>;
const limit = 100;

/** Enumerate existing public records, including every API page. Fail closed on
 * incomplete/invalid responses instead of publishing a misleading partial map. */
export async function sitemapPaths(read: Read): Promise<string[]> {
  const paths = new Set(['/', '/drivers', '/constructors', '/circuits', '/seasons', '/races', '/sources', '/stories', '/time-machine']);
  const addId = (kind: string, id: unknown) => {
    if (typeof id !== 'string' || !/^[1-9][0-9]*$/.test(id) || Number(id) > 2147483647) throw new Error('Invalid sitemap record ID');
    paths.add(`/${kind}/${id}`);
  };
  const paginate = async (endpoint: string, kind: string) => {
    const seen = new Set<unknown>();
    for (let offset = 0; offset <= 100000; offset += limit) {
      const rows = await read(`${endpoint}?limit=${limit}&offset=${offset}`);
      if (rows.length > limit) throw new Error('Invalid sitemap page size');
      for (const row of rows) {
        if (seen.has(row.id)) throw new Error('Repeated sitemap record; pagination did not advance');
        seen.add(row.id);
        addId(kind, row.id);
        if (kind === 'drivers' && typeof row.external_id === 'string' && releasePilot(row.external_id)) {
          const career = await read(`/api/drivers/${row.id}/career`);
          if (career.length === 1 && career[0].external_id === row.external_id && career[0].source_slug === 'f1db') paths.add(`/stories/${row.external_id}`);
        }
      }
      if (rows.length < limit) return;
    }
    throw new Error('Sitemap exceeds API pagination limit');
  };
  const seasons = await read('/api/seasons');
  for (const season of seasons) {
    if (typeof season.year !== 'number' || !Number.isInteger(season.year) || season.year < 1950 || season.year > 2200) throw new Error('Invalid sitemap season');
    paths.add(`/seasons/${season.year}`);

  }
  // Four workers bound database pressure while removing one round-trip per season
  // from the critical path. Pagination inside each catalogue remains sequential.
  const jobs = [
    ...seasons.map(season => () => paginate(`/api/seasons/${season.year}/races`, 'races')),
    ...['drivers', 'constructors', 'circuits'].map(kind => () => paginate(`/api/${kind}`, kind)),
  ];
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < jobs.length) await jobs[next++]();
  }));
  // Entrants have no catalogue API. Include those already discoverable through
  // published, verified lineage, without reading proposed or rejected claims.
  const edges = await read('/api/lineage/network');
  if (edges.length) paths.add('/lineage'); // without a confirmed claim the page is only a notice
  if (publishedMedia().length) paths.add('/media');
  for (const edge of edges) {
    if (edge.entity_type === 'entrant') {
      addId('entrants', edge.subject_id);
      addId('entrants', edge.object_id);
    }
  }
  if (paths.size * 2 > 50000) throw new Error('Split the sitemap before exceeding 50,000 localized URLs');
  return [...paths].sort();
}
