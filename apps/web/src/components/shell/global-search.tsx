'use client';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { icons } from './icons';
import styles from './shell.module.css';

type Item = { type: 'driver' | 'constructor' | 'circuit' | 'season'; id: string; name: string; meta: string; href: string };
export type SearchCopy = { placeholder: string; label: string; hint: string; empty: string; error: string; close: string; groups: Record<Item['type'], string> };

/** Global search: opens from the sidebar, the phone toolbar, Ctrl/⌘+K or "/"; keyboard and screen-reader operable. */
export function GlobalSearch({ locale, copy }: { locale: string; copy: SearchCopy }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [active, setActive] = useState(0);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  const open = useCallback(() => { if (!dialog.current?.open) dialog.current?.showModal(); requestAnimationFrame(() => input.current?.select()); }, []);
  const close = useCallback(() => dialog.current?.close(), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); open(); }
      else if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) { event.preventDefault(); open(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) { setItems([]); setState('idle'); return; }
    const controller = new AbortController();
    setState('loading');
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/${locale}/search?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (!response.ok) throw new Error(String(response.status));
        const body = await response.json() as { items: Item[] };
        setItems(body.items); setActive(0); setState('ready');
      } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setState('error'); }
    }, 160);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, locale]);

  const go = (item: Item) => { close(); setQuery(''); router.push(item.href); };
  const onInputKey = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }  // a search field would otherwise only clear itself
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(index => Math.min(index + 1, items.length - 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(index => Math.max(index - 1, 0)); }
    else if (event.key === 'Enter' && items[active]) { event.preventDefault(); go(items[active]); }
  };
  const optionId = (index: number) => `${listId}-${index}`;

  return <>
    <button type="button" className={styles.searchTrigger} onClick={open} data-testid="global-search-trigger" aria-haspopup="dialog">
      {icons.search}<span>{copy.placeholder}</span><kbd aria-hidden="true">⌘K</kbd>
    </button>
    <button type="button" className={`${styles.iconButton} ${styles.searchIcon}`} onClick={open} aria-label={copy.label} title={copy.label} aria-haspopup="dialog">{icons.search}</button>
    <dialog ref={dialog} className={styles.searchDialog} aria-label={copy.label} data-testid="global-search" onClick={event => { if (event.target === dialog.current) close(); }}>
      <div className={styles.searchPanel}>
        <div className={styles.searchField}>
          {icons.search}
          <input ref={input} type="search" role="combobox" aria-expanded={items.length > 0} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={items[active] ? optionId(active) : undefined}
            value={query} onChange={event => setQuery(event.target.value)} onKeyDown={onInputKey} placeholder={copy.placeholder} aria-label={copy.label} autoComplete="off" spellCheck={false} maxLength={64} />
          <button type="button" className={styles.searchClose} onClick={close}>{copy.close}</button>
        </div>
        <ul id={listId} role="listbox" aria-label={copy.label} className={styles.searchResults}>
          {items.map((item, index) => <li key={`${item.type}-${item.id}`} role="option" id={optionId(index)} aria-selected={index === active}>
            <a href={`/${locale}${item.href}`} className={styles.searchResult} data-active={index === active || undefined} tabIndex={-1}
              onClick={event => { event.preventDefault(); go(item); }} onMouseMove={() => setActive(index)}>
              <span className={styles.searchType}>{copy.groups[item.type]}</span><strong>{item.name}</strong><span className={styles.searchMeta}>{item.meta}</span>
            </a>
          </li>)}
        </ul>
        <p className={styles.searchStatus} role="status" aria-live="polite">
          {state === 'idle' ? copy.hint : state === 'loading' ? '…' : state === 'error' ? copy.error : items.length ? '' : copy.empty}
        </p>
      </div>
    </dialog>
  </>;
}
