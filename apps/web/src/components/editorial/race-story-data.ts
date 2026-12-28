import { cache } from 'react';
import { raceKey, readRaceStory, type RaceBundle } from './race-story-bundle';

/** One file a season, so a race page never loads the stories of the other seasons. */
const bundleOf = cache(async (season: number): Promise<RaceBundle | null> => {
  try { return (await import(`./race-stories/${season}.json`)).default as RaceBundle; } catch { return null; }
});

/** The story of one race and the nearest earlier and later rounds of its season that also have one. */
export async function raceStory(season: number, round: number) {
  const bundle = await bundleOf(season), story = bundle && readRaceStory(bundle, raceKey(season, round));
  if (!bundle || !story) return null;
  const rounds = bundle.stories.map(s => Number(s.race.slice(5))).filter(n => readRaceStory(bundle, raceKey(season, n))).sort((a, b) => a - b);
  return { story, earlier: rounds.filter(n => n < round).at(-1), later: rounds.find(n => n > round) };
}

/** Every published story of one season as a round and a headline. */
export const seasonHeadlines = cache(async (season: number) => {
  const bundle = await bundleOf(season);
  return (bundle?.stories ?? []).flatMap(({ race }) => { const story = readRaceStory(bundle!, race); return story ? [{ round: Number(race.slice(5)), title: story.sections[0].title }] : []; }).sort((a, b) => a.round - b.round);
});
