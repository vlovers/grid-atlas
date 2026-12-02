import { createHash } from 'node:crypto';
import publication from './constructor-encyclopedia.json' with { type: 'json' };

export type ConstructorHistory = {
  constructor_id: string; name: string; dataset_release: string; manuscript_sha256: string;
  activity_seasons: number[]; research_limitations: string;
  sections: { id: string; title: { en: string; uk: string }; body: { en: string; uk: string };
    sources: { url: string; title: string; publisher: string; locator: string; accessed_on: string }[] }[];
};
type Edition = { constructor_id: string; content_sha256: string; actor: string; decision: string;
  verified_on: string; f1db_release: string; checks: { canonical_identity: boolean; source_references: boolean; en_uk_parity: boolean; documented_limits: boolean } };
const https = (value: string) => { try { const u=new URL(value); return u.protocol==='https:' && !u.username && !u.password; } catch { return false; } };
const day = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;

/** Same protected-repository, exact-content automated-edition boundary as PR #425.
 * No draft import, human approval claim, display-name join or inferred organizational lineage.
 */
export function readConstructorHistory(bundle: { articles: ConstructorHistory[]; editions: Edition[] }, externalId: string): ConstructorHistory | null {
  try {
    const articles=bundle.articles.filter(a=>a.constructor_id===externalId);
    const editions=bundle.editions.filter(e=>e.constructor_id===externalId);
    if (articles.length!==1 || editions.length!==1) return null;
    const [article]=articles, [edition]=editions;
    if (edition.actor!=='automated' || edition.decision!=='automated_verified' ||
        edition.f1db_release!==article.dataset_release || article.dataset_release!=='v2026.17.0' ||
        !day(edition.verified_on) ||
        edition.verified_on>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Kyiv'}).format(new Date()) ||
        !edition.checks || edition.checks.canonical_identity!==true || edition.checks.source_references!==true ||
        edition.checks.en_uk_parity!==true || edition.checks.documented_limits!==true ||
        edition.content_sha256!==createHash('sha256').update(JSON.stringify(article)).digest('hex') ||
        !article.name.trim() || !article.sections.length || !article.research_limitations.trim()) return null;
    const ids=new Set<string>();
    for (const s of article.sections) {
      if (ids.has(s.id) || !s.id.startsWith(`${externalId}-history-`) ||
          !s.body.en.trim() || !s.body.uk.trim() || !s.title.en.trim() || !s.title.uk.trim() || !s.sources.length) return null;
      ids.add(s.id);
      if (s.sources.some(source=>!https(source.url) || !source.title.trim() || !source.publisher.trim() || !source.locator.trim() ||
          !day(source.accessed_on) || source.accessed_on>edition.verified_on)) return null;
    }
    return article;
  } catch { return null; }
}

export const constructorHistory = (externalId: string) => readConstructorHistory(publication,externalId);
