import assert from 'node:assert/strict';
import test from 'node:test';
import { teamColours } from '../apps/web/src/lib/team-colors.ts';

const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('every team text variant reaches AA on its neutral surface', () => {
  for (const [id, colour] of Object.entries(teamColours)) {
    assert.ok(contrast(colour.dark, '#141414') >= 4.5, `${id} dark ${contrast(colour.dark, '#141414').toFixed(2)}`);
    assert.ok(contrast(colour.light, '#ffffff') >= 4.5, `${id} light ${contrast(colour.light, '#ffffff').toFixed(2)}`);
  }
});
