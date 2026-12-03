'use client';
import { usePathname } from '@/i18n/navigation';
import { icons } from './icons';
import styles from './shell.module.css';

export type NavItem = { href: string; label: string; icon: keyof typeof icons; short?: string };

/** One landmark that is a vertical sidebar on desktop and a bottom tab bar on phones. */
export function AppNavigation({ locale, label, groups }: { locale: string; label: string; groups: { title?: string; items: NavItem[] }[] }) {
  const pathname = usePathname();
  const current = (href: string) => href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
  return <nav aria-label={label} className={styles.nav} data-testid="main-navigation">
    {groups.map((group, index) => <div key={index} className={styles.navGroup}>
      {group.title && <p className={styles.navTitle}>{group.title}</p>}
      <ul>{group.items.map(item => <li key={item.href}>
        <a href={`/${locale}${item.href}`} aria-current={current(item.href) ? 'page' : undefined} aria-label={item.label} title={item.label}>
          {icons[item.icon]}<span className={styles.navLabel} aria-hidden="true">{item.label}</span><span className={styles.navShort} aria-hidden="true">{item.short ?? item.label}</span>
        </a>
      </li>)}</ul>
    </div>)}
  </nav>;
}
