import type { CSSProperties } from 'react';

/**
 * Contextual team colours keyed by F1DB constructor id. A colour is a fact about livery identity, not a rights-bearing asset.
 * `dark` and `light` are the text/mark variants for the dark and light themes and must reach 4.5:1 on their surface
 * (checked in tests/team-colors.test.mjs); `fill` is the livery swatch used only for non-text marks.
 */
export type TeamColour = { fill: string; dark: string; light: string };
export const teamColours: Record<string, TeamColour> = {
  ferrari: { fill: '#e8002d', dark: '#ff5b6e', light: '#c40023' },
  mclaren: { fill: '#ff8000', dark: '#ff9a3d', light: '#a85400' },
  williams: { fill: '#005aff', dark: '#6b9bff', light: '#0048cc' },
  mercedes: { fill: '#00a19b', dark: '#27d9cf', light: '#006d69' },
  'red-bull': { fill: '#3671c6', dark: '#7aa3e6', light: '#2a5aa3' },
  lotus: { fill: '#0b6b3a', dark: '#3fbf7f', light: '#0b6b3a' },
  brabham: { fill: '#2e7d4f', dark: '#4fc283', light: '#256340' },
  tyrrell: { fill: '#1d4ed8', dark: '#7b9cf0', light: '#1d4ed8' },
  benetton: { fill: '#00a650', dark: '#33cc7a', light: '#0a7a3c' },
  renault: { fill: '#ffd400', dark: '#ffd400', light: '#8a6f00' },
  alpine: { fill: '#0093cc', dark: '#3cb8ee', light: '#0072a0' },
  'aston-martin': { fill: '#229971', dark: '#3ccf9f', light: '#17795a' },
  haas: { fill: '#b6babd', dark: '#b6babd', light: '#595959' },
  sauber: { fill: '#52e252', dark: '#52e252', light: '#2a7a2a' },
  'alfa-romeo': { fill: '#9b0000', dark: '#ff6b6b', light: '#9b0000' },
  'toro-rosso': { fill: '#469bff', dark: '#6cb0ff', light: '#1e63b8' },
  alphatauri: { fill: '#6692ff', dark: '#88a9ff', light: '#2f5bd0' },
  rb: { fill: '#6692ff', dark: '#88a9ff', light: '#2f5bd0' },
  'racing-bulls': { fill: '#6692ff', dark: '#88a9ff', light: '#2f5bd0' },
  brawn: { fill: '#c8d400', dark: '#d9e63a', light: '#6b7200' },
  cooper: { fill: '#1b6b3a', dark: '#4fbf80', light: '#1b6b3a' },
  maserati: { fill: '#1e3a8a', dark: '#7c9af0', light: '#1e3a8a' },
  mercedes_benz: { fill: '#00a19b', dark: '#27d9cf', light: '#006d69' },
  ligier: { fill: '#2563eb', dark: '#7aa2f5', light: '#1d4ed8' },
  jordan: { fill: '#f5c400', dark: '#f5c400', light: '#7a6200' },
  march: { fill: '#e05a00', dark: '#ff8a3d', light: '#a64300' },
  matra: { fill: '#2563eb', dark: '#7aa2f5', light: '#1d4ed8' },
};
const aliases: Record<string, string> = { 'red-bull-racing': 'red-bull', 'team-lotus': 'lotus', 'lotus-f1': 'lotus', 'scuderia-ferrari': 'ferrari', 'williams-grand-prix-engineering': 'williams', 'mclaren-racing': 'mclaren' };

export const teamColourFor = (externalId: string | null | undefined): TeamColour | null =>
  externalId ? teamColours[aliases[externalId] ?? externalId] ?? null : null;

/** Inline custom properties for a `team-context` element; absent teams keep the Grid Atlas red. */
export function teamStyle(externalId: string | null | undefined): CSSProperties | undefined {
  const colour = teamColourFor(externalId);
  return colour ? ({ '--team-fill': colour.fill, '--team-dark': colour.dark, '--team-light': colour.light } as CSSProperties) : undefined;
}
