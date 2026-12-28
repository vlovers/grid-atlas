import persons from './person-names.json';
import races from './grand-prix-races.json';
export { circuitName, circuitIdOfLayout, countryList, countryName, retirementReason } from './place-names';
export type Locale = 'uk' | 'en';

/** The name a reader knows. The full legal name stays on the profile and in structured data. */
export const personName = (row: { common_name?: string | null; name: string }, locale: Locale): string =>
  (locale === 'uk' && row.common_name && (persons as Record<string, string>)[row.common_name]) || row.common_name || row.name;

const prix: Record<string, [string, string]> = {
  '70th-anniversary': ['70-річчя', '70th Anniversary'], 'abu-dhabi': ['Абу-Дабі', 'Abu Dhabi'], argentina: ['Аргентини', 'Argentine'], australia: ['Австралії', 'Australian'], austria: ['Австрії', 'Austrian'], azerbaijan: ['Азербайджану', 'Azerbaijan'], bahrain: ['Бахрейну', 'Bahrain'],
  'barcelona-catalunya': ['Барселони-Каталунії', 'Barcelona-Catalunya'], belgium: ['Бельгії', 'Belgian'], brazil: ['Бразилії', 'Brazilian'], 'caesars-palace': ['Caesars Palace', 'Caesars Palace'], canada: ['Канади', 'Canadian'], china: ['Китаю', 'Chinese'], dallas: ['Далласа', 'Dallas'], detroit: ['Детройта', 'Detroit'],
  eifel: ['Айфелю', 'Eifel'], 'emilia-romagna': ['Емілії-Романьї', 'Emilia Romagna'], europe: ['Європи', 'European'], france: ['Франції', 'French'], germany: ['Німеччини', 'German'], 'great-britain': ['Великої Британії', 'British'], hungary: ['Угорщини', 'Hungarian'], india: ['Індії', 'Indian'], italy: ['Італії', 'Italian'],
  japan: ['Японії', 'Japanese'], korea: ['Кореї', 'Korean'], 'las-vegas': ['Лас-Вегаса', 'Las Vegas'], luxembourg: ['Люксембургу', 'Luxembourg'], malaysia: ['Малайзії', 'Malaysian'], mexico: ['Мексики', 'Mexican'], miami: ['Маямі', 'Miami'], monaco: ['Монако', 'Monaco'], morocco: ['Марокко', 'Moroccan'],
  netherlands: ['Нідерландів', 'Dutch'], pacific: ['Тихого океану', 'Pacific'], pescara: ['Пескари', 'Pescara'], portugal: ['Португалії', 'Portuguese'], qatar: ['Катару', 'Qatar'], russia: ['Росії', 'Russian'], sakhir: ['Сахіра', 'Sakhir'], 'san-marino': ['Сан-Марино', 'San Marino'], 'sao-paulo': ['Сан-Паулу', 'São Paulo'],
  'saudi-arabia': ['Саудівської Аравії', 'Saudi Arabian'], singapore: ['Сінгапуру', 'Singapore'], 'south-africa': ['Південної Африки', 'South African'], spain: ['Іспанії', 'Spanish'], styria: ['Штирії', 'Styrian'], sweden: ['Швеції', 'Swedish'], switzerland: ['Швейцарії', 'Swiss'], turkey: ['Туреччини', 'Turkish'], tuscany: ['Тоскани', 'Tuscan'],
  'united-states': ['США', 'United States'], 'united-states-west': ['США-Захід', 'United States West'],
};
type RaceIdentity = { external_id?: string | null; season_year: number; round: number; official_name: string };
const known = races as unknown as Record<string, [number, string][]>;

/** Which Grand Prix it was; the id and the round must both agree with the pinned archive, otherwise the official name stands. */
export function grandPrix(race: RaceIdentity, locale: Locale): string {
  const entry = known[race.season_year]?.[race.round - 1];
  if (!entry || String(entry[0]) !== race.external_id) return race.official_name;
  if (entry[1] === 'indianapolis') return locale === 'uk' ? 'Індіанаполіс 500' : 'Indianapolis 500';
  const name = prix[entry[1]];
  return !name ? race.official_name : locale === 'uk' ? `Гран-прі ${name[0]}` : `${name[1]} Grand Prix`;
}
export const raceTitle = (race: RaceIdentity, locale: Locale) => { const name = grandPrix(race, locale); return name === race.official_name ? name : locale === 'uk' ? `${name} ${race.season_year}` : `${race.season_year} ${name}`; };

/** Only the word, for a number shown apart from it. */
export const unit = (n: number, locale: Locale, uk: [string, string, string], en: [string, string]) => locale === 'en' ? en[n === 1 ? 0 : 1] : uk[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2];
export const plural = (n: number, locale: Locale, uk: [string, string, string], en: [string, string]) => `${number(n, locale)} ${unit(n, locale, uk, en)}`;
export const number = (value: number, locale: Locale) => new Intl.NumberFormat(locale).format(value);
export const decimal = (value: string | number, locale: Locale) => { const text = String(Number(value)); return locale === 'uk' ? text.replace('.', ',') : text; };
export const longDate = (value: string | null, locale: Locale) => value ? new Intl.DateTimeFormat(locale === 'uk' ? 'uk' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`)).replace(/\s*р\.$/, '') : null;
export const sentences = (text: string, count: number) => (text.match(/[^.!?]+[.!?]+[»”"]?(\s|$)/g) ?? [text]).slice(0, count).join('').trim();
/** 1984, 1986–1988 */
export const yearRanges = (years: readonly number[]) => { const out: number[][] = []; for (const y of [...new Set(years)].sort((a, b) => a - b)) { const last = out.at(-1); if (last && last[1] === y - 1) last[1] = y; else out.push([y, y]); } return out.map(([a, b]) => a === b ? a : `${a}–${b}`).join(', '); };
