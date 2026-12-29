'use client';

import { useEffect, useId, useRef } from 'react';
import type { MediaAsset } from './registry';
import { ImageFrame } from './image-frame';
import { MediaCaption } from './media-caption';
import type { PhotoView } from './view';
import styles from './gallery.module.css';

/** The enlarged photograph with its full record. The dialog stays in the page; its content exists only while it is open. */
export function PhotoViewer({ assets, views, index, setIndex, locale, label }: { assets: readonly MediaAsset[]; views: Readonly<Record<string, PhotoView>>; index: number | null; setIndex: (index: number | null) => void; locale: 'uk' | 'en'; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null), titleId = useId(), uk = locale === 'uk', current = index === null ? null : assets[index], open = index !== null;
  useEffect(() => { if (open && !dialog.current?.open) dialog.current?.showModal(); }, [open]);
  const move = (step: number) => setIndex(((index ?? 0) + step + assets.length) % assets.length);
  return <dialog ref={dialog} onClose={() => setIndex(null)} className={styles.viewer} aria-labelledby={titleId} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
    onKeyDown={event => {
      if (event.key === 'Tab') {
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button, a[href], summary')).filter(element => element.getClientRects().length > 0);
        const active = controls.indexOf(document.activeElement as HTMLElement);
        if (controls.length) { event.preventDefault(); controls[(active + (event.shiftKey ? -1 : 1) + controls.length) % controls.length].focus(); }
      }
      if (assets.length > 1 && ['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); move(event.key === 'ArrowLeft' ? -1 : 1); }
    }}>
    {current && <div className={styles.viewerBody}>
      <header className={styles.toolbar}><h4 id={titleId}>{label}</h4>{assets.length > 1 && <p className={styles.counter} aria-live="polite" aria-atomic="true">{index! + 1} / {assets.length}<span className={styles.srOnly}> · {current.alt[locale]}</span></p>}<button type="button" autoFocus onClick={() => dialog.current?.close()}>{uk ? 'Закрити' : 'Close'} ×</button></header>
      <figure key={current.id} className={styles.fullImage}>
        <ImageFrame source={current.delivery.local_path ?? current.delivery.remote_url} width={current.image.width!} height={current.image.height!} files={views[current.id]?.files} sizes="(max-width: 1100px) 100vw, 1100px"
          alt={current.alt[locale]!} label={label} unavailable={uk ? 'Немає зображення' : 'Image unavailable'} failed={uk ? 'Зображення тимчасово недоступне' : 'Image temporarily unavailable'} eager />
        <MediaCaption asset={current} later={views[current.id]?.later} locale={locale} />
      </figure>
      {assets.length > 1 && <nav className={styles.navigation} aria-label={uk ? 'Навігація зображеннями' : 'Image navigation'}>
        <button type="button" onClick={() => move(-1)}>← {uk ? 'Попереднє' : 'Previous'}</button><button type="button" onClick={() => move(1)}>{uk ? 'Наступне' : 'Next'} →</button>
      </nav>}
    </div>}
  </dialog>;
}
