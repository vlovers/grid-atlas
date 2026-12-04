'use client';
import { useEffect, useState } from 'react';
import { icons } from './icons';
import styles from './shell.module.css';

const KEY = 'grid-atlas-theme';
type Theme = 'light' | 'dark';
const system = (): Theme => (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');

/** Follows the operating system until the reader chooses; the choice is stored locally and applied before first paint. */
export function ThemeToggle({ labels }: { labels: { light: string; dark: string } }) {
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    const stored = document.documentElement.getAttribute('data-theme');
    setTheme(stored === 'light' || stored === 'dark' ? stored : system());
  }, []);
  const next: Theme = theme === 'light' ? 'dark' : 'light';
  return <button type="button" className={styles.iconButton} data-testid="theme-toggle"
    aria-label={next === 'light' ? labels.light : labels.dark} title={next === 'light' ? labels.light : labels.dark}
    onClick={() => {
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem(KEY, next); } catch { /* storage may be blocked; the choice still applies to this page */ }
      setTheme(next);
    }}>
    <span className={styles.iconSun}>{icons.sun}</span><span className={styles.iconMoon}>{icons.moon}</span>
  </button>;
}
