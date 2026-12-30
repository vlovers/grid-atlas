import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const chart = readFileSync('apps/web/src/components/driver/career.tsx', 'utf8');
const tokens = readFileSync('apps/web/src/app/styles.css', 'utf8') + readFileSync('apps/web/src/app/tokens.css', 'utf8');
const mediaCss = readFileSync('apps/web/src/components/media/media.module.css', 'utf8');
const gallery = readFileSync('apps/web/src/components/media/collection.module.css', 'utf8') + readFileSync('apps/web/src/components/media/gallery.module.css', 'utf8');
const publication = JSON.parse(readFileSync('apps/web/src/components/media/publication.json', 'utf8'));

test('data graphic keeps source-driven chart and accessible label with progressive motion', () => {
  assert.match(chart, /list\.map\(\(x, k\) =>/, 'one mark for each recorded start');
  assert.match(chart, /<input type="range"/, 'the chart is read with the keyboard');
  assert.match(chart, /aria-valuetext=/);
  assert.match(chart, /aria-live="polite"/);
  assert.match(tokens, /prefers-reduced-motion: ?reduce/);
});

test('empty imagery stays compact and no unapproved asset is published', () => {
  assert.match(gallery, /\.compact summary/);
  assert.doesNotMatch(gallery, /\.empty::before|min-height: 12rem/);
  assert.match(gallery, /forced-colors: active/);
  assert.equal(publication.lane, 'publication');
  assert.deepEqual(publication.assets, []);
});

test('approved-media gallery layout stays responsive and optional', () => {
  assert.match(gallery, /\.gallery \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(gallery, /max-width: 1100px\) \{ \.gallery \{ grid-template-columns: repeat\(3/);
  assert.match(gallery, /max-width: 700px\) \{ \.gallery \{ grid-template-columns: repeat\(2/);
  assert.doesNotMatch(gallery, /transform|transition/, 'the sheet itself does not move');
  const sheet = readFileSync('apps/web/src/components/media/gallery.tsx', 'utf8');
  assert.match(sheet, /<ShowAll total=\{assets\.length\} limit=\{8\} phone=\{4\}/, 'a long collection opens on request');
  assert.match(sheet, /<Credit asset=\{asset\}/, 'the author and the licence stay under every picture');
});

test('reviewed real photos reveal progressively while motion opt-out is respected', () => {
  assert.match(mediaCss, /@keyframes reviewed-image-appear/);
  assert.match(mediaCss, /prefers-reduced-motion: no-preference/);
  assert.match(mediaCss, /prefers-reduced-motion: reduce/);
  assert.match(mediaCss, /animation: none/);
  assert.match(mediaCss, /object-fit: contain/);
  assert.match(mediaCss, /\.image\[data-loaded='true'\]/);
  const frame = readFileSync('apps/web/src/components/media/image-frame.tsx', 'utf8');
  assert.match(frame, /onLoad=\{\(\) => setLoadedSource\(source\)\}/);
  assert.match(frame, /data-loaded=\{loadedSource === source/);
});
