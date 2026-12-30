'use client';

import { useState, type CSSProperties } from 'react';
import type { PhotoView } from './view';
import styles from './media.module.css';

export type ImageFrameProps = {
  source: string | null; width: number; height: number; alt: string;
  label: string; unavailable: string; failed: string; eager?: boolean;
  /** Smaller copies of this very file. */
  files?: PhotoView['files']; sizes?: string;
  /** Fills a frame of another shape around the focus point; without it the whole photograph is shown. */
  natural?: number; fill?: boolean; focus?: readonly [number, number];
};

/** Keep the exact same reserved frame when the file is absent or fails to load. */
export function ImageFrame({ source, width, height, alt, label, unavailable, failed, eager = false, files = [], sizes = '(max-width: 700px) 100vw, 45vw', fill = false, focus = [.5, .5], natural = width }: ImageFrameProps) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const [loadedSource, setLoadedSource] = useState<string | null>(null);
  const visible = source !== null && source !== failedSource;
  const message = source ? failed : unavailable;
  // A photograph that arrived before the scripts has already fired its event.
  const settled = (node: HTMLImageElement | null) => { if (node?.complete && source && loadedSource !== source && failedSource !== source) { if (node.naturalWidth) setLoadedSource(source); else setFailedSource(source); } };
  const set = (type: string) => files.filter(f => f.type === type).map(f => `${f.path} ${f.width}w`), webp = set('image/webp'), avif = set('image/avif');
  return <div className={styles.frame} data-fill={fill || undefined} style={{ aspectRatio: `${width} / ${height}`, '--ratio': width / height } as CSSProperties}>
    {/* The file has its own copies in several sizes; the image optimizer of the framework is not used. */}
    {visible ? <picture>{avif.length > 0 && <source type="image/avif" srcSet={avif.join(', ')} sizes={sizes} />}<img ref={settled} src={source} width={width} height={height} alt={alt}
      srcSet={webp.length ? [...webp.filter(f => !f.endsWith(` ${natural}w`)), `${source} ${natural}w`].join(', ') : undefined} sizes={webp.length ? sizes : undefined}
      loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async" referrerPolicy="no-referrer" className={styles.image}
      style={fill ? { objectPosition: `${focus[0] * 100}% ${focus[1] * 100}%` } : undefined}
      data-loaded={loadedSource === source ? 'true' : 'false'}
      onLoad={() => setLoadedSource(source)}
      onError={() => setFailedSource(source)} /></picture> : <div className={styles.fallback} role="img" aria-label={`${label}: ${message}`}>
      <div className={styles.marker} aria-hidden="true"><span /> <span /> <span /></div>
      <span className={styles.kicker}>{message}</span>
      <strong>{label}</strong>
    </div>}
  </div>;
}
