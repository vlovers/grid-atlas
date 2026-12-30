import assert from 'node:assert/strict';
import test from 'node:test';
import { frame } from '../scripts/media_factory/crops.mjs';
import { cropMatch, perceptual } from '../scripts/media_factory/dedupe.mjs';

const noise = (w, h, seed) => {
  // blocks of 6 pixels: a picture with shapes, not single dots
  const at = (x, y) => { const n = (Math.floor(x / 6) * 73856093 ^ Math.floor(y / 6) * 19349663 ^ seed * 83492791) >>> 0; return (n * 2654435761 >>> 0) % 256; };
  return { w, h, ratio: w / h, px: Uint8Array.from({ length: w * h }, (_, i) => at(i % w, Math.floor(i / w))) };
};

test('a crop is found inside its full picture and a stranger is not', () => {
  const full = noise(72, 48, 1), w = 36, h = 24, part = { w, h, ratio: 1.5, px: Uint8Array.from({ length: w * h }, (_, i) => full.px[(12 + Math.floor(i / w)) * 72 + 24 + i % w]) };
  const found = cropMatch(full, part, [0.5]);
  assert.ok(found.score > 0.99);
  // neighbouring positions may match equally well: one pixel of 48 is allowed
  [0.333, 0.25, 0.5, 0.5].forEach((v, i) => assert.ok(Math.abs(found.box[i] - v) <= 0.022, `${found.box}`));
  assert.ok(cropMatch(full, noise(36, 24, 9), [0.5]).score < 0.93);
});

test('the perceptual hash ignores brightness', () => {
  const a = noise(32, 32, 3).px, b = Uint8Array.from(a, v => Math.round(v * 0.7 + 20));
  const bits = (BigInt(`0x${perceptual(a)}`) ^ BigInt(`0x${perceptual(b)}`)).toString(2).replaceAll('0', '').length;
  assert.ok(bits <= 4);
});

test('the frame of a cover follows the focus like object-position', () => {
  assert.deepEqual(frame(1600, 900, 1, [0, .5]), { left: 0, top: 0, width: 900, height: 900 });
  assert.deepEqual(frame(1600, 900, 1, [1, .5]).left, 700);
});
