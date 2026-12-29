import { FRAMES } from '@/components/media/frames';
import { ImageFrame } from '@/components/media/image-frame';
import { viewOf } from '@/components/media/presentation';
import type { MediaAsset } from '@/components/media/registry';
import styles from './catalogue.module.css';

/** The picture of a catalogue card. It only repeats the name next to it, so it is decoration; without a photograph the initials keep the row even. */
export function CatalogueFace({ asset, name, kind }: { asset: MediaAsset | undefined; name: string; kind: 'drivers' | 'constructors' }) {
  if (!asset) return <span className={styles.initials} aria-hidden="true">{name.split(/[\s-]+/).filter(Boolean).map(word => word[0]).filter((_, i, all) => i === 0 || i === all.length - 1).join('')}</span>;
  const { focus, files } = viewOf(asset);
  return <ImageFrame source={asset.delivery.local_path} width={FRAMES[kind === 'drivers' ? 'catalogue-driver' : 'catalogue-team'] * 400} height={400} natural={asset.image.width!} fill focus={focus} files={files} sizes={kind === 'drivers' ? '(max-width: 700px) 31vw, 160px' : '(max-width: 700px) 46vw, 260px'} alt="" label={name} unavailable="" failed="" />;
}
