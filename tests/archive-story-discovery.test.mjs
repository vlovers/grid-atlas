import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = path => readFileSync(join(process.cwd(), path), 'utf8');
const root = 'apps/web/src/';
const journeys = read(root + 'components/editorial/archive-story-journeys.tsx');
const entity = read(root + 'components/stories/entity-story-links.tsx');
const driver = read(root + 'components/driver/driver-showcase.tsx');
const constructor = read(root + 'app/[locale]/constructors/[id]/page.tsx');
const catalogue = read(root + 'components/catalogue.tsx');
const storyRoute = read(root + 'app/[locale]/stories/moments/[slug]/page.tsx');
const storyHub = read(root + 'app/[locale]/stories/page.tsx');
const relatedStories = read(root + 'components/stories/editorial-related.ts');
const sitemap = read(root + 'lib/sitemap.ts');
const people = read(root + 'components/stories/editorial-people.ts');

test('archive story cards link to the existing editorial moment route, never driver journey routes', () => {
  assert.match(storyRoute, /export default async function EditorialMoment/);
  assert.match(entity, /\/stories\/moments\/\$\{story\.slug\}/);
  assert.match(journeys, /<StoryList stories=\{stories\}/, 'both panels use one list');
  assert.match(entity, /story\[locale\]\.title/);
  assert.match(entity, /story\[locale\]\.summary/);
  for (const source of [journeys, entity]) {
    assert.equal(source.includes('/stories/${story.slug}'), false);
    assert.match(source, /isAiReviewedStory\(/);
  }
});

test('driver and constructor associations use canonical external identities, not display names', () => {
  assert.match(entity, /storyPeopleFor\(story\.slug\)/);
  assert.match(entity, /person\[0\] === externalId/);
  assert.match(entity, /constructorStorySlugs\[externalId\]/);
  assert.match(people, /"ayrton-senna"/);
  assert.match(people, /"michael-schumacher"/);
  assert.match(entity, /ferrari:/);
  assert.match(entity, /mclaren:/);
  assert.match(entity, /\bbrawn: \['brawn-2009'\]/);
  assert.doesNotMatch(entity, /'brawn-gp':/);
  assert.doesNotMatch(entity, /\.name\s*===\s*externalId/);
});

test('story panels are wired to both profile types and first catalogue page only', () => {
  assert.match(driver, /<EntityStoryLinks kind="driver" externalId=\{driver\.external_id\}/);
  assert.match(constructor, /<EntityStoryLinks kind="constructor" externalId=\{team\.external_id\}/);
  assert.match(catalogue, /page === 1 && !q && !filtered && kind !== 'circuits'/);
  assert.match(catalogue, /<ArchiveStoryJourneys kind=\{kind\}/);
});

test('bilingual layouts are responsive and do not alter circuit publication', () => {
  // Design V2.1: the shared kit section and list, no styles of their own.
  for (const source of [journeys, entity]) assert.match(source, /<Section id=/);
  assert.match(entity, /className=\{kit\.more\}/);
  assert.doesNotMatch(journeys + entity, /\.module\.css/);
  assert.match(journeys, /locale === 'uk'/);
  assert.match(entity, /locale === 'uk'/);
  assert.match(sitemap, /'\/time-machine'/);
  assert.doesNotMatch(entity, /circuit-release|independent_review_pending/);
});

test('archive and entity story copy identifies AI review without claiming human approval', () => {
  for (const source of [journeys, entity]) {
    assert.match(source, /AI-reviewed stories/);
    assert.match(source, /Історії, перевірені ШІ/);
    assert.doesNotMatch(source, /Reviewed editorial stories associated with this profile\./);
    assert.doesNotMatch(source, /через перевірені історії\./);
  }
});

test('unreviewed editorial manuscripts are not directly served or indexed', () => {
  assert.match(storyRoute, /if \(\(locale !== 'uk' && locale !== 'en'\) \|\| !story \|\| !isAiReviewedStory\(slug\)\) notFound\(\)/);
  assert.match(storyRoute, /if \(!story \|\| !isAiReviewedStory\(slug\)\) notFound\(\)/);
  assert.match(storyRoute, /robots: \{ index: true, follow: true \}/);
  assert.match(storyRoute, /const chapters = draftArticle\(slug, locale\)/);
  assert.ok(storyRoute.indexOf('if (!story || !isAiReviewedStory(slug)) notFound()') < storyRoute.indexOf('const chapters = draftArticle(slug, locale)'));
});

test('story hub never links directly to an unpublished manuscript', () => {
  assert.match(storyHub, /const reviewed = editorialStoryPreviews\.filter\(story => isAiReviewedStory\(story\.slug\)\)/);
  assert.equal(storyHub.split('editorialStoryPreviews').length - 1, 2, 'only the import and the reviewed filter name the full list');
  assert.match(read(root + 'app/[locale]/page.tsx'), /editorialStoryPreviews\.filter\(x => isAiReviewedStory\(x\.slug\)\)/);
  assert.doesNotMatch(storyHub, /Відкрити чернетку|Open draft/);
});

test('related-story recommendations only link AI-reviewed manuscripts', () => {
  assert.match(relatedStories, /isAiReviewedStory\(item\.slug\)/);
  assert.match(relatedStories, /item && isAiReviewedStory\(item\.slug\) \? \[item\] : \[\]/);
  assert.match(storyHub, /AI review does not constitute human editorial approval/);
  assert.match(storyHub, /перевірка ШІ не є людським редакційним схваленням/);
});


test('story article uses valid details summary order and no unreachable draft branches', () => {
  assert.match(storyRoute, /<details aria-labelledby="reader-questions">\s*<summary id="reader-questions">/);
  assert.doesNotMatch(storyRoute, /const published =/);
  assert.doesNotMatch(storyRoute, /!published/);
  assert.match(journeys, /Browse all stories/);
  assert.match(journeys, /Переглянути всі історії/);
});
