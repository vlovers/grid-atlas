import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { SiteMenu } from '@/components/atlas/site-menu';
import LanguageSwitcher from '@/i18n/language-switcher';
import styles from '@/components/atlas/shell.module.css';

/** The four exploring tools, in the header menu and on the home page. */
export const exploreItems = (locale: 'uk' | 'en') => locale === 'uk' ? [
  { href: '/stories', label: 'Історії', note: 'Суперництва, дощові гонки й несподівані перемоги' },
  { href: '/atlas', label: 'Атлас історії', note: 'Хто за кого їздив: мережа пілотів і команд' },
  { href: '/time-machine', label: 'Машина часу', note: 'Два роки однієї кар’єри поруч' },
  { href: '/lineage', label: 'Родоводи команд', note: 'Розділ готується: лише підтверджені зміни назв і власників' },
] : [
  { href: '/stories', label: 'Stories', note: 'Rivalries, races in the rain and unexpected wins' },
  { href: '/atlas', label: 'History Atlas', note: 'Who drove for whom: the network of drivers and teams' },
  { href: '/time-machine', label: 'Time Machine', note: 'Two years of one career side by side' },
  { href: '/lineage', label: 'Team lineage', note: 'In preparation: only confirmed changes of name and owner' },
];

export async function SiteHeader({ locale }: { locale: 'uk' | 'en' }) {
  const t = await getTranslations({ locale, namespace: 'UI' }), uk = locale === 'uk';
  const main = [{ href: '/seasons', label: t('seasons') }, { href: '/races', label: t('grandsPrix') }, { href: '/drivers', label: t('driversTitle') }, { href: '/constructors', label: uk ? 'Команди' : 'Teams' }, { href: '/circuits', label: t('circuitsTitle') }];
  return <header className={styles.header} data-testid="site-header"><div>
    <a href={`/${locale}`} className={styles.brand}>Grid Atlas</a>
    <SiteMenu locale={locale} main={main} language={<Suspense><LanguageSwitcher /></Suspense>} explore={exploreItems(locale)}
      copy={{ navigation: t('mainNavigation'), explore: uk ? 'Досліджувати' : 'Explore', menu: uk ? 'Меню' : 'Menu', close: uk ? 'Закрити' : 'Close', search: uk ? 'Пошук в архіві' : 'Search the archive',
        find: t('search'), placeholder: uk ? 'Пілот, траса, рік' : 'Driver, circuit, year', theme: uk ? 'Змінити тему' : 'Change theme' }} />
    <div className={styles.language}><Suspense><LanguageSwitcher /></Suspense></div>
  </div>
    {/* the phone menu is a dialog and needs scripts; without them the same links stand in the header */}
    <noscript><nav className={styles.plain} aria-label={t('mainNavigation')}>{[...main, ...exploreItems(locale), { href: '/search', label: t('search') }].map(item => <a key={item.href} href={`/${locale}${item.href}`}>{item.label}</a>)}</nav></noscript></header>;
}
