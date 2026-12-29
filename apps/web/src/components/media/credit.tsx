import type { MediaAsset } from './registry';
import type { Later } from './view';
import styles from './media.module.css';

/** The one line under a photograph: when, who and on which terms. Everything else is in the enlarged view. */
export function Credit({ asset, later, locale, described = false, children }: { asset: MediaAsset; later: Later | null; locale: 'uk' | 'en'; /** says what the picture shows, where it could be taken for the event of the text */ described?: boolean; children?: React.ReactNode }) {
  const uk = locale === 'uk', year = asset.historical_context.year;
  const notes = [asset.ai_generated ? (uk ? 'Згенерована ШІ ілюстрація · не архівна фотографія' : 'AI-generated illustration · not archival photography') : null, asset.kind === 'car-illustration' ? (uk ? 'Ілюстрація боліда' : 'Car illustration') : null,
    year ? !later ? String(year) : uk ? `Знято ${year}` : `Taken ${year}` : null].filter(Boolean).join(' · ');
  return <figcaption className={styles.credit} data-credit>{children}{described && <span className={styles.described}>{asset.caption[locale]}</span>}<span className={styles.line}>{notes && <span>{notes}</span>}<span className={styles.author} title={asset.creator ?? undefined}>{asset.creator}</span><a href={asset.license.url!} rel="license noreferrer">{asset.license.identifier}</a></span></figcaption>;
}
