import storedPresentation from './presentation.json' with { type: 'json' };
import storedRenditions from './renditions.json' with { type: 'json' };
import type { MediaAsset } from './registry.ts';
import type { Later, PhotoView, RenditionFile } from './view.ts';

/** How a photograph is shown. Kept apart from the registry: the record a person signed never changes when a frame or a size does,
 *  and nothing in these files can make a photograph visible. */
export type Presentation = {
  /** The point that stays inside every frame, as shares of width and height. */
  focus: [number, number];
  /** Drivers in the picture and Grands Prix it was taken at, by archive identity. */
  people: string[]; races: string[];
  picture: 'period_race' | 'period' | 'career' | 'circuit' | 'undated' | Later;
};
export type Renditions = { source_sha256: string; files: RenditionFile[] };
export const NO_PRESENTATION: Presentation = { focus: [.5, .5], people: [], races: [], picture: 'undated' };
const LATER = ['before_career', 'after_career', 'modern_run', 'exhibit', 'replica'], KINDS = ['period_race', 'period', 'career', 'circuit', 'undated', ...LATER];
const slug = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const slugs = (value: unknown) => Array.isArray(value) && value.every(slug);
const sha = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const exact = (value: unknown, fields: string) => Boolean(value) && typeof value === 'object' && Object.keys(value as object).sort().join(' ') === fields;

function records<T>(value: unknown, name: string, valid: (id: string, record: T) => boolean): Record<string, T> {
  const file = value as { schema_version?: unknown; records?: unknown };
  if (!exact(file, 'records schema_version') || file.schema_version !== 1 || !file.records || typeof file.records !== 'object' || Array.isArray(file.records)) throw new Error(`Media ${name}: wrong schema`);
  for (const [id, record] of Object.entries(file.records as Record<string, T>)) if (!slug(id) || !valid(id, record)) throw new Error(`Media ${name}: ${id}: invalid record`);
  return file.records as Record<string, T>;
}
export const parsePresentation = (value: unknown) => records<Presentation>(value, 'presentation', (_id, r) => exact(r, 'focus people picture races') &&
  Array.isArray(r.focus) && r.focus.length === 2 && r.focus.every(n => typeof n === 'number' && n >= 0 && n <= 1) && slugs(r.people) && slugs(r.races) && KINDS.includes(r.picture));
export const parseRenditions = (value: unknown) => records<Renditions>(value, 'renditions', (id, r) => exact(r, 'files source_sha256') && sha(r.source_sha256) && Array.isArray(r.files) &&
  r.files.every(f => exact(f, 'height path sha256 type width') && ['image/webp', 'image/avif'].includes(f.type) && Number.isInteger(f.width) && f.width > 0 && Number.isInteger(f.height) && f.height > 0 && sha(f.sha256) &&
    new RegExp(`^/media/w${f.width}/(driver|constructor|circuit|race)/${id}\\.${f.type.slice(6)}$`).test(f.path)));

const presentation = parsePresentation(storedPresentation), renditions = parseRenditions(storedRenditions);
export const presentationOf = (id: string): Presentation => presentation[id] ?? NO_PRESENTATION;
/** Sizes made from another file than the signed one, or of another shape, are ignored: the signed file is shown. */
export function filesOf(asset: MediaAsset, stored: Record<string, Renditions> = renditions): RenditionFile[] {
  const own = stored[asset.id], { width, height } = asset.image;
  if (!own || own.source_sha256 !== asset.content_sha256 || !width || !height) return [];
  return own.files.filter(f => f.width <= width && Math.abs(f.width / f.height / (width / height) - 1) < .01).sort((a, b) => a.width - b.width);
}
export function viewOf(asset: MediaAsset): PhotoView {
  const { focus, picture } = presentationOf(asset.id);
  return { focus, later: LATER.includes(picture) ? picture as Later : null, files: filesOf(asset).map(({ path, type, width }) => ({ path, type, width })) };
}
