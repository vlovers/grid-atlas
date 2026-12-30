import { createHash } from 'node:crypto';
import stored from './season-encyclopedia.json' with { type: 'json' };

type Bilingual = { en: string; uk: string };
/** `page` is the full name in the archive; the season page knows its address. */
export type Mention = { text: string; kind: string; page: string };
export type SeasonHistory = {
  season: number; dataset_release: string; research_limitations: string;
  sections: { id: string; title: Bilingual; body: Bilingual; links: { en: Mention[]; uk: Mention[] }; rounds: number[];
    sources: { url: string; title: string; publisher: string; locator: string; accessed_on: string }[] }[];
};
type Edition = { season: number; content_sha256: string; actor: string; decision: string; verified_on: string; f1db_release: string };
type Bundle = { articles: SeasonHistory[]; editions: Edition[] };
const publication: Bundle = stored;
const https = (value: string) => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } };
const day = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const filled = (text: Bilingual) => Boolean(text.en.trim() && text.uk.trim());

/** Same boundary as the constructor histories: one article and one automated edition whose digest matches the exact text. */
export function readSeasonHistory(bundle: Bundle, year: number): SeasonHistory | null {
  try {
    const articles = bundle.articles.filter(a => a.season === year), editions = bundle.editions.filter(e => e.season === year);
    if (articles.length !== 1 || editions.length !== 1) return null;
    const [article] = articles, [edition] = editions;
    if (edition.actor !== 'automated' || edition.decision !== 'automated_verified' || edition.f1db_release !== article.dataset_release ||
        article.dataset_release !== (year === 2026 ? 'v2026.23.0' : 'v2026.17.0') || !day(edition.verified_on) ||
        edition.verified_on > new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date()) ||
        edition.content_sha256 !== createHash('sha256').update(JSON.stringify(article)).digest('hex') ||
        !article.sections.length || !article.research_limitations.trim()) return null;
    if (new Set(article.sections.map(s => s.id)).size !== article.sections.length) return null;
    const sound = article.sections.every(s => s.id.startsWith(`season-${year}-`) && filled(s.title) && filled(s.body) && s.sources.length > 0 &&
      s.sources.every(x => https(x.url) && x.title.trim() && x.publisher.trim() && x.locator.trim() && day(x.accessed_on) && x.accessed_on <= edition.verified_on));
    return sound ? article : null;
  } catch { return null; }
}

export const seasonHistory = (year: number) => readSeasonHistory(publication, year);
/** The nearest earlier and later seasons that have an article. */
export const seasonNeighbours = (year: number) => {
  const years = publication.articles.map(a => a.season).filter(y => seasonHistory(y)).sort((a, b) => a - b);
  return { earlier: years.filter(y => y < year).at(-1), later: years.find(y => y > year) };
};
/** The page description and the structured data must say the same: the opening of the article, or nothing. */
export const seasonDescription = (year: number, locale: string) =>
  seasonHistory(year)?.sections[0].body[locale === 'uk' ? 'uk' : 'en'].replace(/\s+/g, ' ').slice(0, 180).replace(/\s+\S*$/, '');
