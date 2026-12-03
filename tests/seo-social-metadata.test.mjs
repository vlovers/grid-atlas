import assert from 'node:assert/strict';
import test from 'node:test';
import { routeMetadata, withSocial } from '../apps/web/src/lib/seo.ts';

const original = process.env.SITE_URL;
const restore = () => { if (original === undefined) delete process.env.SITE_URL; else process.env.SITE_URL = original; };

test('absolute localized home titles also populate social metadata',()=>{
  const meta=withSocial('uk','/',{title:{absolute:'Атлас історії'},description:'Історія Формули-1'});
  assert.equal(meta.openGraph.title,'Атлас історії');
  assert.equal(meta.twitter.title,'Атлас історії');
});

test('shared links carry the page title, description, canonical URL and language', () => {
  process.env.SITE_URL = 'https://atlas.example';
  try {
    const meta = withSocial('uk', '/circuits/4', { ...routeMetadata('uk', '/circuits/4'), title: 'Монца', description: 'Опис' });
    assert.equal(meta.openGraph?.url, 'https://atlas.example/uk/circuits/4');
    assert.equal(meta.openGraph?.title, 'Монца');
    assert.equal(meta.openGraph?.description, 'Опис');
    assert.equal(meta.openGraph?.locale, 'uk_UA');
    assert.deepEqual(meta.openGraph?.alternateLocale, ['en_GB']);
    assert.equal(meta.twitter?.card, 'summary');
    assert.equal(meta.twitter?.title, 'Монца');
    assert.equal(meta.alternates?.canonical, 'https://atlas.example/uk/circuits/4');
  } finally { restore(); }
});

test('English pages use the English locale and keep paginated canonical URLs', () => {
  process.env.SITE_URL = 'https://atlas.example';
  try {
    const meta = withSocial('en', '/circuits/4?page=2', { ...routeMetadata('en', '/circuits/4?page=2'), title: 'Monza · Page 2' });
    assert.equal(meta.openGraph?.locale, 'en_GB');
    assert.equal(meta.openGraph?.url, 'https://atlas.example/en/circuits/4?page=2');
    assert.equal(meta.openGraph?.description, undefined, 'absent descriptions are omitted, never invented');
  } finally { restore(); }
});

test('without a configured origin no absolute URL is invented', () => {
  delete process.env.SITE_URL;
  try {
    const meta = withSocial('en', '/drivers', { ...routeMetadata('en', '/drivers'), title: 'Drivers' });
    assert.equal(meta.openGraph?.url, undefined);
    assert.equal(meta.alternates, undefined);
    assert.equal(meta.robots && typeof meta.robots === 'object' && 'index' in meta.robots ? meta.robots.index : undefined, false);
  } finally { restore(); }
});
