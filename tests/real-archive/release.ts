import { expect, type APIRequestContext } from '@playwright/test';

/** The two audited releases, as in packages/data-importer/import_seasons.py. */
const audited: Record<string, string> = {
  'v2026.17.0': '0f1717eaebae646b7ced9ca96f6be3282c1c1d435d0a9d75f2c00f40feb7d2a8',
  'v2026.23.0': '05ed5fda08177dfd69eae523955acbf46c032f5cdf01315388463bcc7f9c681e',
};
/** The checksum this database must show: that of the newest audited release it holds. F1DB_RELEASE, when set, says which one it has to be. */
export async function archiveChecksum(request: APIRequestContext, api: string): Promise<string> {
  const rows: { slug: string; release_tag: string; sha256: string }[] = (await (await request.get(`${api}/sources`)).json()).data.filter((row: { slug: string }) => row.slug === 'f1db');
  for (const row of rows) expect(row.sha256, row.release_tag).toBe(audited[row.release_tag]);
  const newest = rows.map(row => row.release_tag).sort().at(-1)!;
  if (process.env.F1DB_RELEASE) expect(newest).toBe(process.env.F1DB_RELEASE);
  return audited[newest];
}
