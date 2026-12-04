import { NextResponse } from 'next/server';
import { getData, type CatalogueEntity } from '@/lib/api';

export const dynamic = 'force-dynamic';

export type SearchItem = { type: 'driver' | 'constructor' | 'circuit' | 'season'; id: string; name: string; meta: string; href: string };
const kinds = [['drivers', 'driver', 4], ['constructors', 'constructor', 3], ['circuits', 'circuit', 3]] as const;
const span = (row: CatalogueEntity) => row.first_season ? (row.first_season === row.last_season || !row.last_season ? `${row.first_season}` : `${row.first_season}–${row.last_season}`) : '';

/** Bounded, read-only lookup behind the global search. It never reads drafts and is never indexed (X-Robots-Tag). */
export async function GET(request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale !== 'uk' && locale !== 'en') return new Response('Not found', { status: 404 });
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().replace(/\s+/g, ' ');
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (q.length < 2 || q.length > 64) return NextResponse.json({ items: [] }, { headers });
  const lower = q.toLocaleLowerCase();
  const wins = locale === 'uk' ? 'перемог' : 'wins';
  const races = locale === 'uk' ? 'гонок' : 'races';
  const groups = await Promise.all(kinds.map(async ([path, type, take]) => {
    try {
      const rows = await getData<CatalogueEntity>(`/api/${path}?${new URLSearchParams({ q, limit: '12', offset: '0' })}`);
      // Name prefix first, then archive size, so "sen" finds Senna before incidental substrings.
      const rank = (row: CatalogueEntity) => (row.name.toLocaleLowerCase().split(/\s+/).some(word => word.startsWith(lower)) ? 0 : 1);
      return [...rows].sort((a, b) => rank(a) - rank(b) || (b.races ?? 0) - (a.races ?? 0)).slice(0, take).map((row): SearchItem => ({
        type, id: row.id, name: row.name, href: `/${path}/${row.id}`,
        meta: [span(row), type !== 'circuit' && row.wins ? `${row.wins} ${wins}` : '', row.races ? `${row.races} ${races}` : ''].filter(Boolean).join(' · '),
      }));
    } catch { return []; }
  }));
  const items: SearchItem[] = groups.flat();
  if (/^(19[5-9]\d|20\d{2})$/.test(q)) items.unshift({ type: 'season', id: q, name: locale === 'uk' ? `Сезон ${q}` : `${q} season`, meta: '', href: `/seasons/${q}` });
  return NextResponse.json({ items }, { headers });
}
