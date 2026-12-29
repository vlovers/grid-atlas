import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { FRAMES } from '@/components/media/frames';
import { LicensedMedia } from '@/components/media/licensed-media';
import { racePhotos } from '@/components/media/choose';
import { publishedMedia } from '@/components/media/library';
import type { MediaAsset, MediaSubject } from '@/components/media/registry';
import { subjectMediaKinds } from '@/components/media/registry';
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
let grouped: { list: readonly MediaAsset[]; by: Map<string, MediaAsset[]> } | undefined;
export function photosOf(subject: MediaSubject): MediaAsset[] {
  const list = publishedMedia();
  if (subject.type === 'race') return racePhotos(list, subject.id);
  if (grouped?.list !== list) grouped = { list, by: Map.groupBy(list, a => `${a.subject.type}:${a.subject.id}`) };
  return (grouped.by.get(`${subject.type}:${subject.id}`) ?? []).filter(a => subjectMediaKinds(subject).includes(a.kind));
}
/** `frame` fills a named shape around the focus point; without it the whole photograph is shown. `card` leaves the enlarged view to the page behind it. */
export function Photo({ asset, label, locale, cover = false, frame, card = false, sizes, described }: { asset: MediaAsset; label: string; locale: 'uk' | 'en'; cover?: boolean; frame?: keyof typeof FRAMES; card?: boolean; sizes?: string; described?: boolean }) {
  return <div className={cover ? styles.cover : styles.photo} data-card={card || undefined}><LicensedMedia assets={[asset]} assetId={asset.id} subject={asset.subject} label={label} locale={locale} presentation={cover ? 'hero' : 'archive'} ratio={frame ? FRAMES[frame] ?? undefined : undefined} card={card} described={described} sizes={sizes ?? (cover ? '(max-width: 700px) 100vw, 55vw' : undefined)} /></div>;
}

export function Note({ label, children }: { label: string; children: ReactNode }) {
  return <details className={styles.note}><summary>{label}</summary><div>{children}</div></details>;
}
