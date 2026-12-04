import publication from './publication.json';
import { selectMediaCollection, type MediaAsset, type MediaSubject } from './registry';

/** The first asset that passes the publication rights gate for a subject, or null. Candidates are never read here. */
export function approvedImage(subject: MediaSubject, locale: 'uk' | 'en'): { src: string; alt: string; width: number; height: number; asset: MediaAsset } | null {
  const asset = selectMediaCollection(publication.assets as MediaAsset[], subject).find(item => item.delivery.local_path);
  const { width, height } = asset?.image ?? {};
  return asset?.delivery.local_path && width && height ? { src: asset.delivery.local_path, alt: asset.alt[locale] ?? "", width, height, asset } : null;
}
