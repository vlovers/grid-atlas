import { MediaGallery } from './gallery';
import { selectMediaCollection, type MediaAsset, type MediaSubject } from './registry';
import { viewOf } from './presentation';
import styles from './collection.module.css';
import { mediaCollectionCopy } from './collection-copy';
export function MediaCollection({assets,subject,label,locale,asOf,exclude}:{assets:readonly MediaAsset[];subject:MediaSubject;label:string;locale:'uk'|'en';asOf?:string;/** already shown on this page */exclude?:ReadonlySet<string>}){
 const t=mediaCollectionCopy[locale];const eligible=selectMediaCollection(assets,subject,asOf);const shown=eligible.filter(asset=>!exclude?.has(asset.id));const heading=`${subject.type}-${subject.id}-media-title`;
 if (eligible.length && !shown.length) return null;
 if (!shown.length) return <details className={styles.compact} data-testid="media-collection" data-media-subject={`${subject.type}:${subject.id}`}>
  <summary>{locale === 'uk' ? 'Фотоархів' : 'Image archive'}</summary>
  <div data-testid="editorial-empty-media"><p>{t.empty}</p><p>{t.emptyNote}</p><a className={styles.source} href={`/${locale}/sources`}>{t.source} ↗</a></div>
 </details>;
 return <section id="photographs" tabIndex={-1} className={styles.collection} aria-labelledby={heading} data-testid="media-collection" data-media-subject={`${subject.type}:${subject.id}`}>
  <header><h3 id={heading}>{locale === 'uk' ? 'Фотографії' : 'Photographs'}</h3><p>{shown.length}</p></header>
  <MediaGallery assets={shown} views={Object.fromEntries(shown.map(asset => [asset.id, viewOf(asset)]))} label={label} locale={locale} />
 </section>;
}
