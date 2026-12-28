import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { LicensedMedia } from '@/components/media/licensed-media';
import publication from '@/components/media/publication.json';
import { selectMediaCollection, type MediaAsset, type MediaSubject } from '@/components/media/registry';
import styles from './kit.module.css';

export { styles as kit };
const Arrow = () => <svg viewBox="0 0 26 14" aria-hidden="true"><path d="M0 7h24M18 1l6 6-6 6" /></svg>;
export const Go = ({ href, children }: { href: string; children: ReactNode }) => href.startsWith('#') ? <a href={href} className={styles.go}>{children}<Arrow /></a> : <Link href={href} className={styles.go}>{children}<Arrow /></Link>;

export function Section({ id, title, note, more, children, testId, constructorId, className = '' }: { id: string; title: string; note?: ReactNode; more?: ReactNode; children: ReactNode; testId?: string; /** names the archive identity whose text this is */ constructorId?: string; className?: string }) {
  return <section id={id} tabIndex={-1} aria-labelledby={`${id}-title`} className={`${styles.section} ${className}`} data-testid={testId} data-constructor-id={constructorId}>
    <header className={styles.head}><h2 id={`${id}-title`}>{title}</h2>{note && <p>{note}</p>}{more}</header>{children}</section>;
}

export function Stats({ items, testId }: { items: readonly { value: ReactNode; label: ReactNode }[]; testId?: string }) {
  return <dl className={styles.stats} data-testid={testId}>{items.map((item, i) => <div key={i}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>;
}

/** Approved photographs of one subject; the media registry is the only gate. The first is the cover, the rest go into the text. */
export const photosOf = (subject: MediaSubject): MediaAsset[] => selectMediaCollection(publication.assets as MediaAsset[], subject);
export function Photo({ asset, label, locale, cover = false }: { asset: MediaAsset; label: string; locale: 'uk' | 'en'; cover?: boolean }) {
  return <div className={cover ? styles.cover : styles.photo}><LicensedMedia assets={publication.assets as MediaAsset[]} assetId={asset.id} subject={asset.subject} label={label} locale={locale} presentation={cover ? 'hero' : 'archive'} /></div>;
}

export function Note({ label, children }: { label: string; children: ReactNode }) {
  return <details className={styles.note}><summary>{label}</summary><div>{children}</div></details>;
}
