import { Section, kit } from '@/components/kit';
import { Link } from '@/i18n/navigation';
import { editorialStoryPreviews } from './editorial-previews';
import { isAiReviewedStory } from './editorial-publication';
import { storyPeopleFor } from './editorial-people';

type Kind = 'driver' | 'constructor';
type Locale = 'en' | 'uk';
type Story = (typeof editorialStoryPreviews)[number];

/** Editorial associations, not claims about contracts, constructor continuity or official starts. */
const constructorStorySlugs: Record<string, readonly string[]> = {
  ferrari: ['schumacher-ferrari-1996-2000', 'massa-2008', 'villeneuve-arnoux-1979'],
  mclaren: ['lauda-hunt-1976', 'senna-prost-1988-89', 'button-canada-2011'],
  brawn: ['brawn-2009'],
  'bmw-sauber': ['kubica-bmw-2008'],
  'toro-rosso': ['vettel-monza-2008'],
  'racing-point': ['perez-sakhir-2020'],
};

export function storiesForArchiveEntity(kind: Kind, externalId: string) {
  return editorialStoryPreviews.filter(story => {
    if (!isAiReviewedStory(story.slug)) return false;
    return kind === 'driver'
      ? storyPeopleFor(story.slug).some(person => person[0] === externalId)
      : (constructorStorySlugs[externalId] ?? []).includes(story.slug);
  });
}

export const StoryList = ({ stories, locale }: { stories: readonly Story[]; locale: Locale }) => <ul className={kit.more}>{stories.map(story => <li key={story.slug}>
  <Link href={`/stories/moments/${story.slug}`}><h3>{story[locale].title}</h3><p>{story.year}. {story[locale].summary}</p></Link></li>)}</ul>;

export function EntityStoryLinks({ kind, externalId, locale }: { kind: Kind; externalId: string; locale: Locale }) {
  const stories = storiesForArchiveEntity(kind, externalId);
  if (!stories.length) return null;
  const uk = locale === 'uk';
  return <Section id="entity-stories" testId="entity-story-links" title={uk ? 'За межами протоколу' : 'Beyond the race results'} note={uk ? 'Історії, перевірені ШІ' : 'AI-reviewed stories'}>
    <StoryList stories={stories} locale={locale} />
    <p className={kit.caption}>{uk ? 'Зв’язок тематичний і не підтверджує контрактів чи спадковості команд.' : 'These thematic links do not establish contracts or team continuity.'}</p>
  </Section>;
}
