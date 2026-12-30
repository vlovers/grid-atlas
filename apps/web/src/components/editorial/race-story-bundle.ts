import { createHash } from 'node:crypto';
import type { Mention } from './season-encyclopedia';

type Bilingual = { en: string; uk: string };
export type RaceStory = {
  race: string; dataset_release: string; research_limitations: string;
  sections: { id: string; title: Bilingual; body: Bilingual; links: { en: Mention[]; uk: Mention[] };
    sources: { url: string; title: string; publisher: string; locator: string; accessed_on: string }[] }[];
};
type Edition = { race: string; content_sha256: string; actor: string; decision: string; verified_on: string; f1db_release: string };
export type RaceBundle = { stories: RaceStory[]; editions: Edition[] };
const https = (value: string) => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } };
const day = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const filled = (text: Bilingual) => Boolean(text.en.trim() && text.uk.trim());
/** `1976-09`: the season and the round, the same in every release of the archive. */
export const raceKey = (season: number, round: number) => `${season}-${String(round).padStart(2, '0')}`;

/** Same boundary as the season histories: one story and one automated edition whose digest matches the exact text. */
export function readRaceStory(bundle: RaceBundle, race: string): RaceStory | null {
  try {
    const stories = bundle.stories.filter(s => s.race === race), editions = bundle.editions.filter(e => e.race === race);
    if (stories.length !== 1 || editions.length !== 1) return null;
    const [story] = stories, [edition] = editions;
    if (edition.actor !== 'automated' || edition.decision !== 'automated_verified' || edition.f1db_release !== story.dataset_release ||
        story.dataset_release !== (race.startsWith('2026') ? 'v2026.23.0' : 'v2026.17.0') || !day(edition.verified_on) ||
        edition.verified_on > new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date()) ||
        edition.content_sha256 !== createHash('sha256').update(JSON.stringify(story)).digest('hex') ||
        !story.sections.length || !story.research_limitations.trim()) return null;
    if (new Set(story.sections.map(s => s.id)).size !== story.sections.length) return null;
    const sound = story.sections.every(s => s.id.startsWith(`race-${race}-`) && filled(s.title) && filled(s.body) && s.sources.length > 0 &&
      s.sources.every(x => https(x.url) && x.title.trim() && x.publisher.trim() && x.locator.trim() && day(x.accessed_on) && x.accessed_on <= edition.verified_on));
    return sound ? story : null;
  } catch { return null; }
}
