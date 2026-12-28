/* Kept apart from names.ts, so a client component can count without loading the name tables. */
export type Locale = 'uk' | 'en';
/** Only the word, for a number shown apart from it. */
export const unit = (n: number, locale: Locale, uk: [string, string, string], en: [string, string]) => locale === 'en' ? en[n === 1 ? 0 : 1] : uk[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2];
export const plural = (n: number, locale: Locale, uk: [string, string, string], en: [string, string]) => `${number(n, locale)} ${unit(n, locale, uk, en)}`;
export const number = (value: number, locale: Locale) => new Intl.NumberFormat(locale).format(value);
