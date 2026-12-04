import styles from './profile-tabs.module.css';
import { TabRedirect } from './tab-redirect';

export const profileTabKeys = ['overview', 'biography', 'career', 'results', 'statistics', 'media'] as const;
export type ProfileTab = typeof profileTabKeys[number];
export const profileTabs: Record<'en' | 'uk', Record<ProfileTab, string>> = {
  en: { overview: 'Overview', biography: 'Biography', career: 'Career', results: 'Results', statistics: 'Statistics', media: 'Media' },
  uk: { overview: 'Огляд', biography: 'Біографія', career: 'Кар’єра', results: 'Результати', statistics: 'Статистика', media: 'Медіа' },
};
export const parseTab = (value: string | string[] | undefined): ProfileTab => profileTabKeys.find(key => key === value) ?? 'overview';
export { TabRedirect };

/** Server-rendered content tabs: every tab is its own URL (?tab=), so deep links, crawling and no-JS use all work. */
export function ProfileTabs({ label, active, locale, params }: { label: string; active: ProfileTab; locale: 'en' | 'uk'; params?: Record<string, string> }) {
  const href = (key: ProfileTab) => { const query = new URLSearchParams(params); if (key !== 'overview') query.set('tab', key); return query.size ? `?${query}` : '?'; };
  return <nav data-testid="profile-section-nav" className={styles.tabs} aria-label={label}>{profileTabKeys.map(key =>
    <a key={key} href={href(key)} aria-current={key === active ? 'page' : undefined}>{profileTabs[locale][key]}</a>)}</nav>;
}
