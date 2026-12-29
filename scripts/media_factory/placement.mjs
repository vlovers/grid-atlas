/** Where the site puts a photograph. The pages of V2.1 take the photographs of a subject in the order of the registry:
 *  the first is the cover, the rest go into the text and the archive. So the order in which records are written is the choice of the cover.
 *
 * node scripts/media_factory/placement.mjs <checkout of the site> <f1db.zip>      refreshes docs/media/media-factory/ui/site-places.json
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '../..');
export const PLACES = path.join(root, 'docs/media/media-factory/ui/site-places.json');
const ORDER = { period_race: 0, circuit: 0, career: 1, period: 1, before_career: 2, undated: 3, modern_run: 4, exhibit: 5, after_career: 6, replica: 7 };

/** Frames measured on the built site at 1440 and 390 px. Without a ratio the page shows the whole photograph;
 *  with one the frame starts at the top edge and the bottom may stay outside. "focus" is not read by these pages yet. */
export const FRAMES = {
  'driver-cover': { wide: [633], phone: [354] }, 'full-cover': { wide: [1438], phone: [388] }, 'race-cover': { wide: [628], phone: [354] }, 'season-cover': { wide: [733], phone: [354] }, story: { wide: [733], phone: [354] },
  'driver-text': { wide: [521], phone: [354] }, archive: { wide: [633], phone: [354] }, 'home-team': { wide: [566], phone: [354] }, 'home-face': { wide: [200, 3 / 4], phone: [162, 3 / 4] },
  'home-lead': { wide: [770, 770 / 414], phone: [388, 1.6] }, 'home-big': { wide: [733, 1.6], phone: [388, 1.6] }, 'home-rest': { wide: [218, 4 / 3], phone: [126, 4 / 3] },
};

/** Smaller is earlier. Lists are compared from left to right. */
export function rank(asset, entry) {
  const main = entry.roles[0], top = entry.cover?.top ? 0 : 1, cover = entry.cover ? 0 : 1, later = ORDER[entry.picture] ?? 3;
  const first = asset.subject.type === 'driver'
    // the first photograph of a driver is also the 3:4 card on the home page: a face, and of the years when the driver raced
    ? [main === 'portrait' ? later > 3 ? 3 : 0 : !top ? 1 : entry.roles.includes('portrait') ? 2 : 4, later, (entry.links?.drivers ?? []).length > 1 ? 1 : 0, asset.image.width / asset.image.height > 1.2 ? 1 : 0, top]
    : [top, main === 'portrait' ? 1 : 0, cover, later];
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

/** All places of a subject on the site. `first` and `next` name the frame of the first photograph and of the others. */
export function places(subject, site) {
  const { home, stories } = site, of = (type, id) => subject.type === type && subject.id === id;
  const out = { first: [], next: [] };
  if (subject.type === 'driver') {
    out.first.push({ frame: 'driver-cover', where: 'обкладинка сторінки пілота' });
    out.next.push({ frame: 'driver-text', where: 'розповідь і фотоархів на сторінці пілота' });
    if (home.drivers.includes(subject.id)) out.first.unshift({ frame: 'home-face', where: 'головна, «Легендарні пілоти»' });
  } else if (subject.type === 'constructor') {
    out.first.push({ frame: 'full-cover', where: 'обкладинка сторінки команди' });
    out.next.push({ frame: 'driver-text', where: 'розділи історії та фотоархів на сторінці команди' });
    if (home.constructors.includes(subject.id)) out.first.unshift({ frame: 'home-team', where: 'головна, «Команди та їхні найкращі роки»' });
  } else if (subject.type === 'circuit') {
    out.first.push({ frame: 'full-cover', where: 'обкладинка сторінки траси' });
    out.next.push({ frame: 'archive', where: 'фотоархів на сторінці траси' });
  } else {
    out.first.push({ frame: 'race-cover', where: 'обкладинка сторінки гонки' });
    out.next.push({ frame: 'archive', where: 'розповідь і фотоархів на сторінці гонки' });
    if (of('race', home.lead)) out.first.unshift({ frame: 'home-lead', where: 'головна, велика історія першого екрана' });
    if (home.rivals.includes(subject.id)) out.first.unshift(home.rivals[0] === subject.id ? { frame: 'home-big', where: 'головна, велика картка історій' } : { frame: 'home-rest', where: 'головна, мала картка історій' });
  }
  for (const s of stories) if ((subject.type === 'race' ? s.races : subject.type === 'driver' ? s.drivers : []).includes(subject.id))
    out.first.push({ frame: 'story', where: `історія «${s.title}»` });
  return out;
}

if (process.argv[1] === import.meta.filename) {
  const site = path.resolve(process.argv[2]), load = file => import(pathToFileURL(path.join(site, 'apps/web/src', file)));
  const { homeSelection: h } = await load('content/home-selection.ts'), { editorialRaceCoordinates: coordinates } = await load('components/stories/editorial-race-coordinates.ts'), { storyPeople } = await load('components/stories/editorial-people.ts');
  const { f1dbRows } = await import('./identities.mjs'), rounds = new Map(f1dbRows(process.argv[3], 'races').map(r => [`${r.year}:${r.round}`, String(r.id)]));
  const race = (year, round) => { const id = rounds.get(`${year}:${round}`); if (!id) throw new Error(`no race ${year}:${round}`); return id; };
  const { editorialStoryPreviews } = await load('components/stories/editorial-previews.ts'), titles = Object.fromEntries(editorialStoryPreviews.map(s => [s.slug, s.uk.title]));
  const git = (...a) => execFileSync('git', ['-C', site, ...a], { encoding: 'utf8' }).trim();
  const out = { schema_version: 1, site_commit: git('rev-parse', 'HEAD'),
    home: { lead: race(h.lead.season, h.lead.round), rivals: h.rivals.map(r => race(r.season, r.round)), drivers: h.drivers, constructors: h.constructors },
    stories: Object.keys(titles).sort().map(slug => ({ slug, title: titles[slug], races: (coordinates[slug] ?? []).map(([y, r]) => race(y, r)), drivers: (storyPeople[slug] ?? []).map(([id]) => id) })) };
  mkdirSync(path.dirname(PLACES), { recursive: true });
  writeFileSync(PLACES, `${JSON.stringify(out, null, 1)}\n`);
  console.log(out.stories.length, 'stories,', out.home.rivals.length + 1, 'home races');
}
export const sitePlaces = () => JSON.parse(readFileSync(PLACES, 'utf8'));
