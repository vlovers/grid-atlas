/**
 * Deterministic check that the numbers and proper names in a sentence occur in the sources the circuit
 * cites. This is token support, not proof that a source states the whole assertion; it is reported as
 * `automated_source_token_match` and never as human or full semantic verification.
 */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']s\b/g, '').replace(/\s+/g, ' ');
const STOP = new Set(['grand', 'prix', 'formula', 'world', 'championship', 'british', 'french', 'italian', 'german', 'american', 'australian', 'spanish', 'texan', 'brazilian', 'monaco', 'turn', 'turns']);

export function claimTokens(en: string): string[] {
  const numbers = en.match(/\d[\d.,\u00a0 ]*\d|\d/g) ?? [];
  const names = (en.match(/(?<!^)(?<![.!?]\s)\b\p{Lu}[\p{L}'’-]{3,}/gu) ?? []).filter(w => !STOP.has(fold(w)));
  return [...new Set([...numbers.map(n => n.trim()), ...names])];
}

export function missingTokens(en: string, corpusText: string): string[] {
  const hay = fold(corpusText);
  const hayDigits = hay.replace(/(?<=\d)[.,\s](?=\d{3}\b)/g, '');
  return claimTokens(en).filter(token => {
    const t = fold(token).replace(/[.,]$/, '');
    if (/^\d/.test(t)) return !(hay.includes(t) || hay.includes(t.replace('.', ',')) || hay.includes(t.replace(',', '.')) || hayDigits.includes(t.replace(/[.,\s]/g, '')));
    return !hay.includes(t);
  });
}
