import { Go, Section } from '@/components/kit';
import { editorialStoryPreviews } from '@/components/stories/editorial-previews';
import { isAiReviewedStory } from '@/components/stories/editorial-publication';
import { StoryList } from '@/components/stories/entity-story-links';

type Locale = 'uk' | 'en';
type Kind = 'drivers' | 'constructors';
const journeys = {
  drivers: ['lauda-hunt-1976', 'senna-prost-1988-89', 'villeneuve-arnoux-1979', 'vettel-monza-2008', 'button-canada-2011', 'perez-sakhir-2020', 'kubica-bmw-2008', 'massa-2008'],
  constructors: ['schumacher-ferrari-1996-2000', 'brawn-2009', 'senna-prost-1988-89', 'vettel-monza-2008', 'kubica-bmw-2008', 'perez-sakhir-2020'],
} as const;

export function publishedArchiveJourneys(kind: Kind) {
  return journeys[kind].flatMap(slug => {
    const story = editorialStoryPreviews.find(item => item.slug === slug);
    return story && isAiReviewedStory(slug) ? [story] : [];
  });
}

/** AI-reviewed story links only; never expose drafts or imply human editorial approval. */
export function ArchiveStoryJourneys({ kind, locale }: { kind: Kind; locale: Locale }) {
  const stories = publishedArchiveJourneys(kind);
  if (!stories.length) return null;
  const uk = locale === 'uk';
  return <Section id="archive-journeys" testId="archive-story-journeys" title={uk ? 'За цифрами — історії' : 'Beyond the statistics'} note={uk ? 'Історії, перевірені ШІ' : 'AI-reviewed stories'} more={<Go href="/stories">{uk ? 'Переглянути всі історії' : 'Browse all stories'}</Go>}>
    <StoryList stories={stories} locale={locale} />
  </Section>;
}
