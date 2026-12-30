export type CatalogueParams = { page?: string | string[]; q?: string | string[]; decade?: string | string[]; achievement?: string | string[]; place?: string | string[]; sort?: string | string[]; view?: string | string[] };
export type CatalogueView = 'list' | undefined;
export type CatalogueFilters = { decade?: string; achievement?: string; place?: string; sort?: string };
export const PAGE_SIZE = 100;
/** Whole rows on every screen: 8 x 6 drivers, 6 x 8 teams, 6 or 3 in a row on a tablet, 3 or 2 on a phone. */
export const PICTURE_PAGE_SIZE = 48;
export const MAX_OFFSET = 100000;

/** `pictures`: this catalogue has a view with photographs, which is the usual one and holds fewer cards. */
export function catalogueParams(params: CatalogueParams, pictures = false) {
  // pictures are the usual view; the text list is asked for
  const view: CatalogueView = params.view === 'list' ? 'list' : undefined, size = pictures && !view ? PICTURE_PAGE_SIZE : PAGE_SIZE;
  const raw = typeof params.page === 'string' ? params.page : '1';
  const value = /^[1-9][0-9]*$/.test(raw) ? Number(raw) : 1;
  const page = Number.isSafeInteger(value) && value <= MAX_OFFSET / size + 1 ? value : 1;
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : '';
  // unknown values are ignored, so an old or damaged link still opens the catalogue
  const filters: CatalogueFilters = {};
  if (typeof params.decade === 'string' && /^(19[5-9]|20\d)0$/.test(params.decade)) filters.decade = params.decade;
  if (params.achievement === 'winner' || params.achievement === 'champion') filters.achievement = params.achievement;
  if (typeof params.place === 'string' && params.place.trim()) filters.place = params.place.trim().slice(0, 100);
  if (typeof params.sort === 'string' && ['races', 'wins', 'titles', 'first', 'last'].includes(params.sort)) filters.sort = params.sort;
  return { page, offset: (page - 1) * size, size, q, filters, view };
}

export function pageHref(path: string, page: number, q = '', filters: CatalogueFilters = {}, view?: CatalogueView) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  for (const [name, value] of Object.entries(filters)) if (value) params.set(name, value);
  if (view) params.set('view', view);
  if (page > 1) params.set('page', String(page));
  return params.size ? `${path}?${params}` : path;
}

export function validId(id: string) {
  return /^[1-9][0-9]*$/.test(id) && Number(id) <= 2147483647;
}
