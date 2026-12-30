import 'server-only';
import { circuitName, personName, raceTitle, type Locale } from '@/content/names';
import { getOptionalArchiveData, type CatalogueEntity, type RaceProfile } from '@/lib/api';
import type { MediaSubject } from './registry';

/** The page of each pictured subject. Only an exact archive identity becomes a link; a name is never evidence. */
export async function subjectLinks(subjects: readonly MediaSubject[], locale: Locale) {
  const found = await Promise.all([...new Map(subjects.map(s => [`${s.type}:${s.id}`, s])).entries()].map(async ([key, subject]) => {
    if (subject.type === 'race') {
      const race = (await getOptionalArchiveData<{ id: string; external_id?: string; kind: string }>(`/api/search?${new URLSearchParams({ q: subject.id, limit: '20' })}`)).value?.filter(r => r.kind === 'races' && r.external_id === subject.id) ?? [];
      const profile = race.length === 1 ? (await getOptionalArchiveData<RaceProfile>(`/api/races/${race[0].id}`)).value?.[0] : undefined;
      return profile && [key, { href: `/races/${profile.id}`, label: raceTitle(profile, locale) }] as const;
    }
    const rows = (await getOptionalArchiveData<CatalogueEntity>(`/api/${subject.type}s?${new URLSearchParams({ q: subject.id, limit: '20' })}`)).value?.filter(r => r.external_id === subject.id) ?? [];
    return rows.length === 1 ? [key, { href: `/${subject.type}s/${rows[0].id}`, label: subject.type === 'circuit' ? circuitName({ external_id: rows[0].external_id, common_name: rows[0].common_name, name: rows[0].name }, locale) : personName(rows[0], locale) }] as const : undefined;
  }));
  return new Map<string, { href: string; label: string }>(found.filter(x => !!x));
}
