/** Where the site puts a photograph. A subject takes its photographs in the order of the registry, so the order of the records is the choice of the cover;
 *  a race without its own picture, a season and a story choose among all photographs by the rules of the site (choose.ts).
 *
 * node scripts/media_factory/placement.mjs <checkout of the site> <newest f1db.zip> <part folder>...      refreshes docs/media/media-factory/ui/site-places.json
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '../..');
export const PLACES = path.join(root, 'docs/media/media-factory/ui/site-places.json');
const ORDER = { period_race: 0, circuit: 0, career: 1, period: 1, before_career: 2, undated: 3, modern_run: 4, exhibit: 5, after_career: 6, replica: 7 };

const LATER = new Set(['modern_run', 'exhibit', 'after_career', 'before_career', 'replica']);

/** Widths measured on the built site at 1440 and 390 px. The proportions come from frames.ts of the site; null shows the whole photograph, no higher than `high`. */
const WIDTHS = {
  'driver-cover': [633, 354, 555], 'team-cover': [731, 354, 555], 'race-cover': [627, 354, 555], 'season-cover': [731, 354, 555], 'story-cover': [727, 354, 555], text: [718, 354], 'circuit-cover': [1438, 388], gallery: [314, 171],
  'home-lead': [732, 390], 'home-big': [733, 390], 'home-rest': [220, 128], 'home-face': [202, 164], 'home-season': [675, 354], 'home-team': [566, 354], 'catalogue-driver': [148, 110], 'catalogue-team': [202, 170],
};
const ON_PHONE = { 'home-lead': 1.6, 'circuit-cover': 1.6 };
export function framesOf(ratios) {
  return Object.fromEntries(Object.entries(WIDTHS).map(([name, [wide, phone, high = null]]) => {
    // the team on the home page is the only place without a name in frames.ts
    if (!(name in ratios) && name !== 'home-team') throw new Error(`${name}: the site has no such frame`);
    const ratio = ratios[name] ?? null;
    return [name, { wide: [wide, ratio, high], phone: [phone, ON_PHONE[name] ?? ratio, high] }];
  }));
}

const wide = entry => entry.web.width > entry.web.height;
/** Smaller is earlier. Lists are compared from left to right. */
export function rank(asset, entry) {
  const main = entry.roles[0], top = entry.cover?.top ? 0 : 1, cover = entry.cover ? 0 : 1, later = ORDER[entry.picture] ?? 3;
  const first = asset.subject.type === 'driver'
    // the first photograph of a driver is also the 3:4 card on the home page: a face, and of the years when the driver raced
    ? [main === 'portrait' ? later > 3 ? 3 : 0 : !top ? 1 : entry.roles.includes('portrait') ? 2 : 4, later, (entry.links?.drivers ?? []).length > 1 ? 1 : 0, asset.image.width / asset.image.height > 1.2 ? 1 : 0, top]
    // the site takes the first large horizontal picture of the time for a team, so such pictures stand first
    : [...(asset.subject.type === 'constructor' ? [wide(entry) && entry.web.width >= 1000 ? LATER.has(entry.picture) ? 1 : 0 : 2] : asset.subject.type === 'race' ? [LATER.has(entry.picture) ? 1 : 0] : []), top, main === 'portrait' ? 1 : 0, cover, later];
  return [...first, -(entry.quality?.rating ?? 2), entry.evidence_level, asset.id];
}
export function compare(a, b) {
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  return 0;
}
/** Records in the order in which the site has to find them: subject by subject, the best cover first. */
export function siteOrder(assets, evidence) {
  const ranks = new Map(assets.map(a => [a.id, rank(a, evidence.get(a.id))])), key = a => `${a.subject.type}:${a.subject.id}`;
  return [...assets].sort((a, b) => key(a).localeCompare(key(b), 'en', { numeric: true }) || compare(ranks.get(a.id), ranks.get(b.id)));
}
/** A photograph that the acceptance starts with: a recommended cover or a portrait without a separate question. */
export const isPriority = entry => !entry.checks.length && Boolean(entry.cover?.top || entry.roles.includes('portrait'));

/** For every place that shows one photograph first: the candidates in the order in which the site would take them.
 *  When the first is rejected, the next takes the place. `choose` is choose.ts of the site. */
export function sequences(ordered, evidence, { home, stories }, champions, choose) {
  const look = id => { const e = evidence.get(id); return { focus: e.focus, people: e.links.drivers ?? [], races: (e.links.races ?? []).map(String), picture: e.picture }; };
  const open = ordered.map(a => ({ ...a, image: { ...a.image, width: evidence.get(a.id).web.width, height: evidence.get(a.id).web.height } })), out = [], add = (key, ids, frames) => { if (ids.length) out.push({ key, ids, frames }); };
  const drain = first => { let rest = open; const ids = []; for (;;) { const a = first(rest); if (!a) return ids; ids.push(a.id); rest = rest.filter(b => b !== a); } };
  const of = type => Map.groupBy(open.filter(a => a.subject.type === type), a => a.subject.id), at = (frame, where) => ({ frame, where });
  for (const [id, list] of of('driver')) add(`driver:${id}`, list.map(a => a.id), [...(home.drivers.includes(id) ? [at('home-face', 'головна, «Легендарні пілоти»')] : []), at('driver-cover', 'обкладинка сторінки пілота'), at('catalogue-driver', 'каталог пілотів')]);
  for (const [id, list] of of('constructor')) add(`constructor:${id}`, list.map(a => a.id), [...(home.constructors.includes(id) ? [at('home-team', 'головна, «Команди та їхні найкращі роки»')] : []), at('team-cover', 'обкладинка сторінки команди'), at('catalogue-team', 'каталог команд')]);
  for (const [id, list] of of('circuit')) add(`circuit:${id}`, list.map(a => a.id), [at('circuit-cover', 'обкладинка сторінки траси')]);
  const own = of('race'), timely = open.filter(a => !LATER.has(evidence.get(a.id).picture)), linked = new Map();
  for (const a of timely) if (['driver', 'constructor'].includes(a.subject.type)) for (const race of look(a.id).races) linked.set(race, [...(linked.get(race) ?? []), a]);
  for (const id of new Set([...own.keys(), ...linked.keys()])) {
    const ids = [...(own.get(id) ?? []).filter(a => timely.includes(a)), ...(linked.get(id) ?? []).sort((a, b) => Number(wide(evidence.get(b.id))) - Number(wide(evidence.get(a.id))))].map(a => a.id);
    const front = id === home.lead ? [at('home-lead', 'головна, велика історія першого екрана')] : id === home.rivals[0] ? [at('home-big', 'головна, велика картка історій')] : home.rivals.includes(id) ? [at('home-rest', 'головна, мала картка історій')] : [];
    add(`race:${id}`, ids, [...front, at('race-cover', 'обкладинка сторінки гонки')]);
  }
  for (const year of [...new Set(open.map(a => a.historical_context.year))].filter(y => y >= 1950).sort())
    add(`season:${year}`, drain(rest => choose.seasonPhotos(rest, year, champions[year] ?? null, look).cover), [at('home-season', `головна, шкала сезонів, ${year}`), at('season-cover', `обкладинка сезону ${year}`)]);
  for (const s of stories) {
    const shown = rest => choose.storyPhotos(rest, { people: s.drivers, races: s.races, years: s.years }, look), mine = a => a.subject.type === 'race' && s.races.includes(a.subject.id) || look(a.id).races.some(id => s.races.includes(id)), text = shown(open).text;
    add(`story:${s.slug}`, drain(rest => shown(rest).cover), [at('story-cover', `історія «${s.title}»`)]);
    // the text holds several photographs at once; `all` means that none of them waits for another
    for (const [key, list, note] of [['text', text.filter(mine), ''], ['context', text.filter(a => !mine(a)), ', під фото названо іншу гонку']]) if (list.length) out.push({ key: `${key}:${s.slug}`, all: true, ids: list.map(a => a.id), frames: [at('text', `текст історії «${s.title}»${note}`)] });
  }
  return out;
}
export const NEXT = { driver: { frame: 'gallery', where: 'розповідь і фотоархів на сторінці пілота' }, constructor: { frame: 'gallery', where: 'розділи історії та фотоархів на сторінці команди' }, circuit: { frame: 'gallery', where: 'фотоархів на сторінці траси' }, race: { frame: 'text', where: 'розповідь і фотоархів на сторінці гонки' } };
/** The places of one photograph when `gone` are rejected. */
export function placesOf(asset, list, gone = new Set()) {
  const first = list.filter(s => !s.all && s.ids.find(id => !gone.has(id)) === asset.id), among = list.filter(s => s.all && s.ids.includes(asset.id));
  return [...first.flatMap(s => s.frames), ...(first.some(s => s.key === `${asset.subject.type}:${asset.subject.id}`) ? [] : [NEXT[asset.subject.type]]), ...among.flatMap(s => s.frames)];
}
export const sitePlaces = () => JSON.parse(readFileSync(PLACES, 'utf8'));

/** What the pages of one checkout ask for. */
export async function readSite(site, archive) {
  const load = file => import(pathToFileURL(path.join(site, 'apps/web/src', file))), { f1dbRows } = await import('./identities.mjs');
  const { homeSelection: h } = await load('content/home-selection.ts'), { editorialRaceCoordinates: coordinates } = await load('components/stories/editorial-race-coordinates.ts'), { storyPeople } = await load('components/stories/editorial-people.ts');
  const { editorialStoryPreviews } = await load('components/stories/editorial-previews.ts'), { FRAMES } = await load('components/media/frames.ts'), choose = await load('components/media/choose.ts');
  const rounds = new Map(f1dbRows(archive, 'races').map(r => [`${r.year}:${r.round}`, String(r.id)])), race = (year, round) => { const id = rounds.get(`${year}:${round}`); if (!id) throw new Error(`no race ${year}:${round}`); return id; };
  const champions = Object.fromEntries(f1dbRows(archive, 'seasons-driver-standings').filter(r => r.championshipWon).map(r => [r.year, r.driverId]));
  return { choose, champions, places: { schema_version: 2, site_commit: execFileSync('git', ['-C', site, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), frames: framesOf(FRAMES),
    home: { lead: race(h.lead.season, h.lead.round), rivals: h.rivals.map(r => race(r.season, r.round)), drivers: h.drivers, constructors: h.constructors },
    stories: editorialStoryPreviews.map(s => ({ slug: s.slug, title: s.uk.title, years: [...new Set([...(coordinates[s.slug] ?? []).map(([y]) => y), ...(s.year.match(/\d{4}/g) ?? []).map(Number)])], races: (coordinates[s.slug] ?? []).map(([y, r]) => race(y, r)), drivers: (storyPeople[s.slug] ?? []).map(([id]) => id) })) } };
}

if (process.argv[1] === import.meta.filename) {
  const [site, archive, ...folders] = process.argv.slice(2), { readLibrary } = await import('./library.mjs'), { assets, entries } = readLibrary(folders), evidence = new Map(entries.map(e => [e.id, e]));
  const { choose, champions, places } = await readSite(path.resolve(site), archive), queue = siteOrder(assets.filter(a => isPriority(evidence.get(a.id))), evidence);
  // only what the acceptance queue can fill; the package for the interface counts the whole library
  const out = { ...places, sequences: sequences(queue, evidence, places, champions, choose) };
  mkdirSync(path.dirname(PLACES), { recursive: true });
  writeFileSync(PLACES, `${JSON.stringify(out, null, 1)}\n`);
  console.log(out.stories.length, 'stories,', out.sequences.length, 'places with a first photograph');
}
