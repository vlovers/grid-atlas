'use client';

import { useState } from 'react';
import type { MediaAsset } from './registry';
import type { PhotoView } from './view';
import { PhotoViewer } from './viewer';
import styles from './media.module.css';

/** Covers its photograph and opens it with the full record. */
export function PhotoZoom({ asset, view, locale, label }: { asset: MediaAsset; view: PhotoView; locale: 'uk' | 'en'; label: string }) {
  const [index, setIndex] = useState<number | null>(null);
  return <><button type="button" className={styles.open} aria-haspopup="dialog" onClick={() => setIndex(0)}><span className={styles.srOnly}>{locale === 'uk' ? 'Переглянути зображення' : 'View image'}: {asset.alt[locale]}</span></button>
    <PhotoViewer assets={[asset]} views={{ [asset.id]: view }} index={index} setIndex={setIndex} locale={locale} label={label} /></>;
}
