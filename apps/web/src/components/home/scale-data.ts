import { seasonPhotos } from '@/components/media/choose';
import { publishedMedia } from '@/components/media/library';
import { viewOf } from '@/components/media/presentation';
import { outlinePath } from '@/components/kit/outline';
import { personName, plural, type Locale } from '@/content/names';
import type { CatalogueEntity, SeasonSummary } from '@/lib/api';
import type { ScaleSeason } from './season-scale';

/** One row a season for the scale: races, wins of the champion, and only the outlines whose rights are confirmed. */
export function scaleSeasons(summary: readonly SeasonSummary[], circuits: readonly CatalogueEntity[], locale: Locale): ScaleSeason[] {
  const uk = locale === 'uk', place = new Map(circuits.map(c => [c.id, c.last_layout?.id]));
  const open = publishedMedia(), photo = (s: SeasonSummary): ScaleSeason['photo'] => { const a = open.length ? seasonPhotos(open, s.year, s.champion_external_id).cover : undefined; if (!a) return null; const { focus, files } = viewOf(a);
    return { src: a.delivery.local_path!, width: a.image.width!, alt: a.alt[locale]!, creator: a.creator!, license: a.license.identifier!, licenseUrl: a.license.url!, focus, files }; };
  return [...summary].sort((a, b) => a.year - b.year).map(s => ({ year: s.year, photo: photo(s), races: s.races, wins: s.champion_wins, champion: s.champion ? personName({ name: s.champion, common_name: s.champion_common_name }, locale) : null,
    layouts: s.circuit_ids.map(id => place.get(id)).filter((id): id is string => Boolean(id && outlinePath(id))),
    text: [s.champion_wins !== null && s.champion && (uk ? `Чемпіонські перемоги: ${s.champion_wins} із ${s.races}.` : `The champion won ${s.champion_wins} of ${s.races}.`),
      uk ? `Різних переможців за сезон: ${s.winners}, трас: ${s.circuit_ids.length}.` : `${plural(s.winners, locale, ['', '', ''], ['driver', 'drivers'])} won races on ${plural(s.circuit_ids.length, locale, ['', '', ''], ['circuit', 'circuits'])}.`].filter(Boolean).join(' ') }));
}
