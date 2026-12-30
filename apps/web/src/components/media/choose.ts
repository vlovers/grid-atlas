import { selectMediaCollection, type MediaAsset, type MediaSubject } from './registry.ts';
import { presentationOf, type Presentation } from './presentation.ts';

type Look = (id: string) => Presentation;
const LATER = new Set(['modern_run', 'exhibit', 'after_career', 'before_career', 'replica']);
/** A later show, a museum or a champion years afterwards never illustrates the event itself. */
export const contemporary = (asset: MediaAsset, look: Look = presentationOf) => !LATER.has(look(asset.id).picture);
const wide = (a: MediaAsset) => (a.image.width ?? 0) > (a.image.height ?? 0);
const yearOf = (a: MediaAsset) => a.historical_context.year;
export const takenAt = (a: MediaAsset, race: string, look: Look = presentationOf) => (a.subject.type === 'race' && a.subject.id === race) || look(a.id).races.includes(race);

/** Pictures of one Grand Prix: its own, or those of drivers and cars taken there. Never pictures of another race. */
export function racePhotos(assets: readonly MediaAsset[], race: string, asOf?: string, look: Look = presentationOf): MediaAsset[] {
  const subject: MediaSubject = { type: 'race', id: race }, own = selectMediaCollection(assets, subject, asOf).filter(a => contemporary(a, look));
  if (own.length) return own;
  return assets.filter(a => ['driver', 'constructor'].includes(a.subject.type) && look(a.id).races.includes(race) && contemporary(a, look) && selectMediaCollection([a], a.subject, asOf).length === 1)
    .sort((a, b) => Number(wide(b)) - Number(wide(a))).slice(0, 6);
}

/** The first fitting photograph of the time that is not on the page yet; the tests go from the strictest to the loosest. */
export function takePhoto(list: readonly MediaAsset[], used: Set<string>, tests: readonly ((a: MediaAsset) => boolean)[], look: Look = presentationOf): MediaAsset | undefined {
  for (const test of tests) { const hit = list.find(a => !used.has(a.id) && contemporary(a, look) && test(a)); if (hit) { used.add(hit.id); return hit; } }
  return undefined;
}

/** Photographs of one season come from its Grands Prix; the champion opens it when such a picture exists. */
export function seasonPhotos(open: readonly MediaAsset[], year: number, champion: string | null, look: Look = presentationOf): { cover?: MediaAsset; all: MediaAsset[] } {
  const all = open.filter(a => yearOf(a) === year && contemporary(a, look) && (a.subject.type === 'race' || look(a.id).races.length > 0));
  const large = all.filter(a => wide(a) && (a.image.width ?? 0) >= 900);
  // the champion alone rather than somewhere in a group
  const title = champion === null ? [] : large.filter(a => look(a.id).people.includes(champion)).sort((a, b) => look(a.id).people.length - look(b.id).people.length);
  return { cover: title[0] ?? large[0] ?? all.find(wide) ?? all[0], all };
}

/** A story shows its own people in its own years. Without a photograph that may open it, the outline of the circuit stays.
 *  The text of a story about one race may add its people at other Grands Prix of that year, up to two pictures, only while the race itself has fewer; the page names the event under them. */
export function storyPhotos(open: readonly MediaAsset[], story: { people: readonly string[]; races: readonly string[]; years: readonly number[] }, look: Look = presentationOf): { cover?: MediaAsset; text: MediaAsset[] } {
  if (!story.years.length) return { text: [] };
  // a story of one Grand Prix opens only with that Grand Prix; a story of a season or of years may open with its hero
  const event = story.races.length === 1 && new Set(story.years).size === 1;
  const from = Math.min(...story.years), to = Math.max(...story.years), here = (a: MediaAsset) => story.people.filter(id => look(a.id).people.includes(id) || (a.subject.type === 'driver' && a.subject.id === id));
  const own = (a: MediaAsset) => story.races.some(race => takenAt(a, race, look));
  // somebody else at the same race: a view of the race may stand in the text, a portrait may not, and neither opens the story
  const stranger = (a: MediaAsset) => here(a).length === 0 && (a.subject.type === 'driver' || look(a.id).people.length > 0);
  const rank = (a: MediaAsset) => { const cast = here(a); return (own(a) ? 0 : 20) + (stranger(a) ? 40 : 0) - cast.length * 4 + (cast.length ? story.people.indexOf(cast[0]) * 6 : 12) + ((a.image.width ?? 0) < 900 ? 10 : 0) + Math.max(0, look(a.id).people.length - cast.length); };
  // two frames of the same moment tell the same thing twice
  const moment = (a: MediaAsset) => look(a.id).races.length ? `${look(a.id).races[0]}:${here(a).sort()}` : a.id;
  const list = open.filter(a => yearOf(a) !== null && yearOf(a)! >= from && yearOf(a)! <= to && contemporary(a, look) && (here(a).length > 0 || (own(a) && a.subject.type !== 'driver'))).sort((a, b) => rank(a) - rank(b)); // equal photographs keep the order of the registry, which is an editorial choice
  const single = list.filter((a, i) => list.findIndex(b => moment(b) === moment(a)) === i), first = single.find(a => !stranger(a) && (own(a) || (!event && here(a).includes(story.people[0]))));
  const others = single.filter(a => a !== first);
  if (!event) return { cover: first, text: first ? others.slice(0, 4) : [] };
  const there = others.filter(own).slice(0, 4), context = others.filter(a => !own(a) && here(a).length > 0 && look(a.id).picture === 'period_race');
  return { cover: first, text: [...there, ...context.slice(0, Math.max(0, 2 - there.length))] };
}
