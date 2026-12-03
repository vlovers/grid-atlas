import { Suspense, type ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import LanguageSwitcher from '@/i18n/language-switcher';
import { AppNavigation, type NavItem } from './app-navigation';
import { GlobalSearch, type SearchCopy } from './global-search';
import { ThemeToggle } from './theme-toggle';
import styles from './shell.module.css';

type Locale = 'uk' | 'en';
const copy: Record<Locale, { search: SearchCopy; light: string; dark: string; encyclopedia: string; explore: string; tagline: string; sections: Record<string, string> }> = {
  en: {
    search: { placeholder: 'Search the archive', label: 'Search the archive', hint: 'Type at least two letters, or a year.', empty: 'No match in the archive.', error: 'Search is unavailable. Try again.', close: 'Close',
      groups: { driver: 'Driver', constructor: 'Team', circuit: 'Circuit', season: 'Season' } },
    light: 'Switch to light theme', dark: 'Switch to dark theme', encyclopedia: 'Encyclopedia', explore: 'Explore', tagline: 'Formula 1 history', sections: { drivers: 'Drivers', constructors: 'Teams', circuits: 'Circuits', seasons: 'Seasons', stories: 'Stories', atlas: 'Atlas', time: 'Time', lineage: 'Lineage' },
  },
  uk: {
    search: { placeholder: 'Пошук в архіві', label: 'Пошук в архіві', hint: 'Введіть щонайменше дві літери або рік.', empty: 'В архіві нічого не знайдено.', error: 'Пошук недоступний. Спробуйте ще раз.', close: 'Закрити',
      groups: { driver: 'Пілот', constructor: 'Команда', circuit: 'Траса', season: 'Сезон' } },
    light: 'Увімкнути світлу тему', dark: 'Увімкнути темну тему', encyclopedia: 'Енциклопедія', explore: 'Досліджуйте', tagline: 'Історія Формули 1', sections: { drivers: 'Пілоти', constructors: 'Команди', circuits: 'Траси', seasons: 'Сезони', stories: 'Історії', atlas: 'Атлас', time: 'Час', lineage: 'Родовід' },
  },
};

/** Persistent application shell: sidebar on desktop, compact top bar and bottom tabs on phones. */
export async function AppShell({ locale, children, footer }: { locale: Locale; children: ReactNode; footer: ReactNode }) {
  const [t] = await Promise.all([getTranslations({ locale, namespace: 'UI' })]);
  const c = copy[locale];
  const encyclopedia: NavItem[] = [
    { href: '/drivers', label: t('driversTitle'), icon: 'drivers', short: c.sections.drivers }, { href: '/constructors', label: t('constructorsTitle'), icon: 'constructors', short: c.sections.constructors },
    { href: '/circuits', label: t('circuitsTitle'), icon: 'circuits', short: c.sections.circuits }, { href: '/seasons', label: t('seasons'), icon: 'seasons', short: c.sections.seasons },
  ];
  const explore: NavItem[] = [
    { href: '/stories', label: locale === 'uk' ? 'Історії пілотів' : 'Driver stories', icon: 'stories', short: c.sections.stories },
    { href: '/atlas', label: locale === 'uk' ? 'Атлас історії' : 'History Atlas', icon: 'atlas', short: c.sections.atlas },
    { href: '/time-machine', label: t('timeMachineNav'), icon: 'timeMachine', short: c.sections.time },
    { href: '/lineage', label: t('lineageTitle'), icon: 'lineage', short: c.sections.lineage },
  ];
  return <div className={styles.shell} data-testid="app-shell">
    <header className={styles.sidebar} data-testid="site-header">
      <a href={`/${locale}`} className={styles.brand} aria-label="GRID ATLAS">
        <span className={styles.mark} aria-hidden="true" /><span className={styles.wordmark}><strong>GRID ATLAS</strong><small>{c.tagline}</small></span>
      </a>
      <div className={styles.search}><GlobalSearch locale={locale} copy={c.search} /></div>
      <AppNavigation locale={locale} label={t('mainNavigation')} groups={[{ title: c.encyclopedia, items: encyclopedia }, { title: c.explore, items: explore }]} />
      <div className={styles.tools}>
        <ThemeToggle labels={{ light: c.light, dark: c.dark }} />
        <Suspense><LanguageSwitcher /></Suspense>
      </div>
    </header>
    <div className={styles.column}>
      <main id="content" tabIndex={-1}>{children}</main>
      {footer}
    </div>
  </div>;
}
