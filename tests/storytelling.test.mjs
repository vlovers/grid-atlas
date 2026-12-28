import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('art is decorative original code; historical publication manifests and remote media are not imported', () => {
  const art = readFileSync('apps/web/src/components/stories/motorsport-art.tsx', 'utf8');
  assert.match(art, /aria-hidden="true"/);
  assert.doesNotMatch(art, /<image|<img|https?:\/\/|candidates\.json|publication\.json|docs\/editorial|ayrton|mclaren|ferrari/i);
});
