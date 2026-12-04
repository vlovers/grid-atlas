import { Suspense, type ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import LanguageSwitcher from '@/i18n/language-switcher';
import { AppNavigation, type NavItem } from './app-navigation';
import { GlobalSearch, type SearchCopy } from './global-search';
import { ThemeToggle } from './theme-toggle';
import styles from './shell.module.css';

type Locale = 'uk' | 'en';
const copy: Record<Locale, { search: SearchCopy; light: string; dark: string; tagline: string; home: string; sections: Record<string, string> }> = {
  en: {
    search: { placeholder: 'Search drivers, teams, circuits, seasons…', label: 'Search the archive', hint: 'Type at least two letters, or a year.', empty: 'No match in the archive.', error: 'Search is unavailable. Try again.', close: 'Close',
      groups: { driver: 'Driver', constructor: 'Team', circuit: 'Circuit', season: 'Season' } },
    light: 'Switch to light theme', dark: 'Switch to dark theme', tagline: 'The Formula 1 Historical Encyclopedia', home: 'Home',
    sections: { home: 'Home', drivers: 'Drivers', constructors: 'Teams', circuits: 'Circuits', seasons: 'Seasons', stories: 'Stories', atlas: 'Atlas', time: 'Time', lineage: 'Lineage' },
  },
  uk: {
    search: { placeholder: 'Пошук пілотів, команд, трас, сезонів…', label: 'Пошук в архіві', hint: 'Введіть щонайменше дві літери або рік.', empty: 'В архіві нічого не знайдено.', error: 'Пошук недоступний. Спробуйте ще раз.', close: 'Закрити',
      groups: { driver: 'Пілот', constructor: 'Команда', circuit: 'Траса', season: 'Сезон' } },
    light: 'Увімкнути світлу тему', dark: 'Увімкнути темну тему', tagline: 'Історична енциклопедія Формули 1', home: 'Головна',
    sections: { home: 'Головна', drivers: 'Пілоти', constructors: 'Команди', circuits: 'Траси', seasons: 'Сезони', stories: 'Історії', atlas: 'Атлас', time: 'Час', lineage: 'Родовід' },
  },
};

const Brand = ({ locale, className }: { locale: Locale; className: string }) => (
  <a href={`/${locale}`} className={className} aria-label="Grid Atlas">
    <svg viewBox="0 0 40 28" width="40" height="28" aria-hidden="true" focusable="false"><path d="M12 0h9L9 28H0zM26 0h9L23 28h-9z" fill="var(--accent)" /></svg>
    <span>Grid Atlas</span>
  </a>
);

/** Persistent application shell: sidebar and top bar on desktop, compact top bar and bottom tabs on phones. */
export async function AppShell({ locale, children, footer }: { locale: Locale; children: ReactNode; footer: ReactNode }) {
  const t = await getTranslations({ locale, namespace: 'UI' });
  const c = copy[locale];
  const items: NavItem[] = [
    { href: '/', label: c.home, icon: 'home', short: c.sections.home },
    { href: '/drivers', label: t('driversTitle'), icon: 'drivers', short: c.sections.drivers },
    { href: '/constructors', label: t('constructorsTitle'), icon: 'constructors', short: c.sections.constructors },
    { href: '/circuits', label: t('circuitsTitle'), icon: 'circuits', short: c.sections.circuits },
    { href: '/seasons', label: t('seasons'), icon: 'seasons', short: c.sections.seasons },
    { href: '/stories', label: locale === 'uk' ? 'Історії пілотів' : 'Driver stories', icon: 'stories', short: c.sections.stories },
    { href: '/atlas', label: locale === 'uk' ? 'Атлас історії' : 'History Atlas', icon: 'atlas', short: c.sections.atlas },
    { href: '/time-machine', label: t('timeMachineNav'), icon: 'timeMachine', short: c.sections.time },
    { href: '/lineage', label: t('lineageTitle'), icon: 'lineage', short: c.sections.lineage },
  ];
  return <div className={styles.shell} data-testid="app-shell">
    <div className={styles.rail}>
      <Brand locale={locale} className={styles.brandDesktop} />
      <AppNavigation locale={locale} label={t('mainNavigation')} groups={[{ title: locale === 'uk' ? 'Досліджувати' : 'Explore', items: items.slice(0, 5) }, { title: locale === 'uk' ? 'Аналіз' : 'Analysis', items: items.slice(6, 9).concat(items.slice(5, 6).slice(0, 0)) }, { title: locale === 'uk' ? 'Редакція' : 'Editorial', items: items.slice(5, 6) }]} />
    </div>
    <div className={styles.column}>
      <header className={styles.topbar} data-testid="site-header">
        <Brand locale={locale} className={styles.brandMobile} />
        <p className={styles.tagline}>{c.tagline}</p>
        <div className={styles.search}><GlobalSearch locale={locale} copy={c.search} /></div>
        <div className={styles.tools}>
          <Suspense><LanguageSwitcher /></Suspense>
          <ThemeToggle labels={{ light: c.light, dark: c.dark }} />
        </div>
      </header>
      <main id="content" tabIndex={-1}>{children}</main>
      {footer}
    </div>
  </div>;
}
