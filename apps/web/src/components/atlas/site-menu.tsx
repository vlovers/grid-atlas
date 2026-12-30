'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from '@/i18n/navigation';
import styles from './shell.module.css';

export type MenuItem = { href: string; label: string; note?: string };
export type MenuCopy = { navigation: string; explore: string; menu: string; close: string; search: string; find: string; placeholder: string; theme: string };

/** The browser itself opens and closes the menu, so the button works before the scripts load; older browsers use the click handler. */
const invoke = (command: 'show-modal' | 'close') => ({ commandfor: 'site-menu', command });
const active = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** Plain anchors keep archive navigation working without scripts and independent of speculative prefetches. */
export function SiteMenu({ locale, main, explore, copy, language }: { locale: string; main: MenuItem[]; explore: MenuItem[]; copy: MenuCopy; language?: React.ReactNode }) {
  const pathname = usePathname(), [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    const outside = (event: Event) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('keydown', key); document.addEventListener('pointerdown', outside); document.addEventListener('focusin', outside);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside); };
  }, [open]);
  // Only a change of page closes the menu: it may have been opened before the scripts arrived.
  const shown = useRef(pathname);
  useEffect(() => { if (shown.current === pathname) return; shown.current = pathname; setOpen(false); dialog.current?.close(); }, [pathname]);
  const link = (item: MenuItem) => ({ href: `/${locale}${item.href}`, 'aria-current': active(pathname, item.href) ? 'page' as const : undefined });
  return <>
    <nav aria-label={copy.navigation} className={styles.navigation}>
      {main.map(item => <a key={item.href} {...link(item)}>{item.label}</a>)}
      <div ref={box} className={styles.exploreBox}>
        <button ref={trigger} type="button" aria-expanded={open} aria-controls="site-explore" className={styles.exploreButton} data-current={explore.some(item => active(pathname, item.href)) || undefined} onClick={() => setOpen(value => !value)}>{copy.explore}</button>
        <div id="site-explore" className={styles.explore} hidden={!open}>{explore.map(item => <a key={item.href} {...link(item)}><b>{item.label}</b><span>{item.note}</span></a>)}</div>
      </div>
    </nav>
    <div className={styles.tools}>
      <a className={styles.icon} href={`/${locale}/search`} aria-label={copy.search}><svg viewBox="0 0 22 22" aria-hidden="true"><circle cx="9.5" cy="9.5" r="6.5" /><path d="M14.5 14.500l5 5" /></svg></a>
      <ThemeButton label={copy.theme} className={styles.icon}><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M18.5 13.300A8 8 0 0 1 8.700 3.500a8 8 0 1 0 9.800 9.800z" /></svg></ThemeButton>
      <button type="button" className={styles.menuButton} aria-haspopup="dialog" {...invoke('show-modal')} onClick={event => { if (!('commandForElement' in event.currentTarget)) dialog.current?.showModal(); }}>{copy.menu}</button>
    </div>
    <dialog ref={dialog} id="site-menu" className={styles.dialog} aria-label={copy.menu}>
      <div className={styles.dialogTop}><strong>Grid Atlas</strong><button type="button" {...invoke('close')} onClick={event => { if (!('commandForElement' in event.currentTarget)) dialog.current?.close(); }}>{copy.close}</button></div>
      <form action={`/${locale}/search`} method="get" role="search" className={styles.find}><input type="search" name="q" maxLength={100} placeholder={copy.placeholder} aria-label={copy.search} /><button type="submit">{copy.find}</button></form>
      <nav aria-label={copy.navigation} className={styles.dialogMain}>{main.map(item => <a key={item.href} {...link(item)}>{item.label}</a>)}</nav>
      <nav aria-label={copy.explore} className={styles.dialogExplore}><p>{copy.explore}</p>{explore.map(item => <a key={item.href} {...link(item)}>{item.label}<span>{item.note}</span></a>)}</nav>
      <div className={styles.dialogEnd}><ThemeButton label={copy.theme}>{copy.theme}</ThemeButton>{language}</div>
    </dialog>
  </>;
}

/** The choice lives in localStorage; without one the system decides (see tokens.css and theme-script.tsx). */
function ThemeButton({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return <button type="button" className={className} aria-label={label} onClick={() => {
    const root = document.documentElement, dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('atlas-theme', root.dataset.theme); } catch { /* Storage is optional. */ }
  }}>{children}</button>;
}
