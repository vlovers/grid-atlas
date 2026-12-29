'use client';

import { useState } from 'react';
import { ShowAll } from '../kit/show-all';
import type { MediaAsset } from './registry';
import { Credit } from './credit';
import { FRAMES } from './frames';
import { ImageFrame } from './image-frame';
import type { PhotoView } from './view';
import { PhotoViewer } from './viewer';
import media from './media.module.css';
import styles from './gallery.module.css';

/** A compact sheet of the approved collection the server selected. The rest opens on request; every picture opens enlarged with its record. */
export function MediaGallery({ assets, views, locale, label, links, all = false }: { assets: readonly MediaAsset[]; views: Readonly<Record<string, PhotoView>>; locale: 'uk' | 'en'; label: string; /** complete addresses, with the locale */ links?: Readonly<Record<string, { href: string; label: string }>>; all?: boolean }) {
  const [index, setIndex] = useState<number | null>(null), uk = locale === 'uk';
  const sheet = <div className={styles.gallery} data-items>{assets.map((asset, i) => { const view = views[asset.id], link = links?.[`${asset.subject.type}:${asset.subject.id}`]; return <figure key={asset.id} className={styles.card}>
    <ImageFrame source={asset.delivery.local_path} width={FRAMES.gallery * 300} height={300} fill={asset.kind !== 'car-illustration'} natural={asset.image.width!} focus={view.focus} files={view.files} sizes="(max-width: 700px) 50vw, 25vw"
      alt={asset.alt[locale]!} label={label} unavailable={uk ? 'Немає зображення' : 'Image unavailable'} failed={uk ? 'Зображення тимчасово недоступне' : 'Image temporarily unavailable'} />
    <button type="button" className={media.open} aria-haspopup="dialog" onClick={() => setIndex(i)}><span className={media.srOnly}>{uk ? 'Переглянути зображення' : 'View image'} {i + 1}: {asset.alt[locale]}</span></button>
    <Credit asset={asset} later={view.later} locale={locale}>{link && <a href={link.href}>{link.label}</a>}</Credit>
  </figure>; })}</div>;
  return <>{all ? sheet : <ShowAll total={assets.length} limit={8} phone={4} more={uk ? `Показати всі фото: ${assets.length}` : `Show all photographs: ${assets.length}`} less={uk ? 'Згорнути' : 'Show fewer'}>{sheet}</ShowAll>}
    <PhotoViewer assets={assets} views={views} index={index} setIndex={setIndex} locale={locale} label={label} /></>;
}
