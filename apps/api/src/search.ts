import reviewedNames from './search-names.json';
/** Search aliases are input hints, never canonical display names or historical claims. */
const aliases: Record<string, string[]> = {
  'michael-schumacher': ['Міхаель Шумахер', 'Михаель Шумахер', 'Michael Shumacher'],
  'lewis-hamilton': ['Льюїс Гамільтон', 'Льюіс Гемілтон', 'Lewis Hemilton'],
  'ayrton-senna': ['Айртон Сенна', 'Ayrton Senna'],
  'charles-leclerc': ['Шарль Леклер'], 'pierre-gasly': ["П'єр Гаслі", 'П’єр Гаслі'],
  'alain-prost': ['Ален Прост'], 'juan-manuel-fangio': ['Хуан Мануель Фанхіо', 'Хуан Мануель Фанжіо'],
  'sebastian-vettel': ['Себастьян Феттель', 'Sebastian Vettel'],
  'max-verstappen': ['Макс Ферстаппен', 'Макс Верстаппен'],
  'fernando-alonso': ['Фернандо Алонсо'], 'niki-lauda': ['Нікі Лауда'],
  'jackie-stewart': ['Джекі Стюарт'], 'jack-brabham': ['Джек Бребем', 'Джек Брабем'],
  'nelson-piquet': ['Нельсон Піке'], 'jim-clark': ['Джим Кларк'],
  'graham-hill': ['Грем Гілл', 'Ґрем Гілл'], 'alberto-ascari': ['Альберто Аскарі'],
  'emerson-fittipaldi': ['Емерсон Фіттіпальді'], 'mika-hakkinen': ['Міка Гаккінен', 'Міка Хаккінен'],
  'nigel-mansell': ['Найджел Менселл'], 'damon-hill': ['Деймон Гілл'],
  'jacques-villeneuve': ['Жак Вільньов'], 'jenson-button': ['Дженсон Баттон'],
  'kimi-raikkonen': ['Кімі Райкконен', 'Kimi Raikkonen'], 'nico-rosberg': ['Ніко Росберг'],
  'denny-hulme': ['Денні Галм', 'Денні Халм'], 'john-surtees': ['Джон Сертіс', 'Джон Сьортіз'],
  'mike-hawthorn': ['Майк Готорн', 'Майк Хоторн'], 'phil-hill': ['Філ Гілл'],
  'james-hunt': ['Джеймс Гант', 'Джеймс Хант'], 'jody-scheckter': ['Джоді Шектер'],
  'giuseppe-farina': ['Джузеппе Фаріна', 'Ніно Фаріна', 'Nino Farina'],
  'keke-rosberg': ['Кеке Росберг'], 'jochen-rindt': ['Йохен Ріндт'],
  ferrari: ['Феррарі'], mclaren: ['Макларен', 'Mc Laren'], williams: ['Вільямс'],
  mercedes: ['Мерседес'], 'red-bull': ['Ред Булл', 'Red Bull Racing'],
  monaco: ['Монако', 'Монте Карло', 'Monte Carlo'], monza: ['Монца'],
  silverstone: ['Сільверстоун'], suzuka: ['Сузука'], 'spa-francorchamps': ['Спа Франкоршам'],
};
const cyrillic: Record<string, string> = {
  а:'a',б:'b',в:'v',г:'h',ґ:'g',д:'d',е:'e',є:'ye',ж:'zh',з:'z',и:'y',і:'i',ї:'yi',й:'y',
  к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ь:'',ю:'yu',я:'ya',
};
export function normalizeSearch(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[а-яіїєґ]/g, c => cyrillic[c] ?? c)
    .replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ø/g, 'o').replace(/ł/g, 'l')
    .replace(/[’'`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/ +/g, ' ');
}
// Bounded optimal-string-alignment distance, including adjacent transpositions.
function distance(a: string, b: string, bound: number): number {
  if (Math.abs(a.length - b.length) > bound) return bound + 1;
  let prevPrev: number[] = [], prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(row[j-1] + 1, prev[j] + 1, prev[j-1] + Number(a[i-1] !== b[j-1]));
      if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1]) row[j] = Math.min(row[j], prevPrev[j-2] + 1);
    }
    prevPrev = prev; prev = row;
  }
  return prev[b.length];
}
const phonetic = (value: string) => value.replace(/dzh/g, 'j').replace(/sch|shch/g, 'sh').replace(/kh/g, 'h').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/yi|ye/g, 'i').replace(/y/g, 'i').replace(/([a-z])\1/g, '$1');
export type SearchIdentity = { kind?: string; id: string; name: string; external_id: string; full_name?: string; common_name?: string; previous_names?: string; place_name?: string };
// Cache only pure normalization, keyed by every current source field and hint.
// Search results, content, approvals and database projections are never cached.
const normalizedHints = new Map<string, string[]>();
function identityHints(identity: SearchIdentity): string[] {
  const values = [identity.name, identity.external_id, identity.full_name, identity.common_name, identity.previous_names, identity.place_name,
    ...(Object.hasOwn(aliases, identity.external_id) ? aliases[identity.external_id] : []),
    ...(Object.hasOwn(reviewedNames, identity.external_id) ? (reviewedNames as Record<string, string[]>)[identity.external_id] : [])];
  const key = JSON.stringify(values);
  const cached = normalizedHints.get(key);
  if (cached) return cached;
  const names = [...new Set(values.filter((value): value is string => Boolean(value)).map(normalizeSearch))];
  if (normalizedHints.size >= 4096) {
    const oldest = normalizedHints.keys().next().value;
    if (oldest !== undefined) normalizedHints.delete(oldest);
  }
  normalizedHints.set(key, names);
  return names;
}
export function searchScore(identity: SearchIdentity, query: string, allowFuzzy = true): number {
  return score(identity, normalizeSearch(query), query, allowFuzzy);
}
function score(identity: SearchIdentity, q: string, query: string, allowFuzzy: boolean): number {
  if (!q) {
    const literal = query.trim().toLowerCase();
    return literal && [identity.name, identity.external_id].some(hint => hint.toLowerCase().includes(literal)) ? 2 : Infinity;
  }
  let best = Infinity;
  for (const name of identityHints(identity)) {
    if (name === q) return 0;
    if (name.startsWith(q)) best = Math.min(best, 1);
    else if (name.includes(q)) best = Math.min(best, 2);
    const tokens = name.split(' '), requested = q.split(' ').sort((a, b) => b.length - a.length);
    // Match distinct tokens: repeated input cannot all match one word.
    const match = (fuzzy: boolean) => {
      const used = new Set<number>();
      return requested.every(term => {
        const index = tokens.findIndex((token, i) => !used.has(i) && (token.startsWith(term) || (fuzzy && term.length >= 4 && distance(term, token, term.length >= 8 ? 2 : 1) <= (term.length >= 8 ? 2 : 1))));
        if (index < 0) return false;
        used.add(index); return true;
      });
    };
    if (match(false)) best = Math.min(best, 3);
    if (allowFuzzy && best > 3 && match(true)) best = Math.min(best, 5);
    if (q.length >= 4 && phonetic(name) === phonetic(q)) best = Math.min(best, 4);
  }
  return best;
}
export function rankedIdentities<T extends SearchIdentity>(identities: T[], query: string): T[] {
  const normalized = normalizeSearch(query);
  let scored = identities.map(identity => ({ identity, score: score(identity, normalized, query, false) }));
  // Spelling suggestions only when literal/token/alias matching found nothing.
  if (!scored.some(row => Number.isFinite(row.score))) scored = identities.map(identity => ({ identity, score: score(identity, normalized, query, true) }));
  return scored
    .filter(row => Number.isFinite(row.score))
    .sort((a, b) => a.score - b.score || Buffer.compare(Buffer.from(a.identity.name), Buffer.from(b.identity.name)) || Buffer.compare(Buffer.from(a.identity.kind ?? ''), Buffer.from(b.identity.kind ?? '')) || Number(a.identity.id) - Number(b.identity.id))
    .map(row => row.identity);
}
