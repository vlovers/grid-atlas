import { getData, type CatalogueEntity } from '@/lib/api';
import { kit } from '@/components/kit';
import { Outline, OutlineCredit } from '@/components/kit/outline';
import { circuitName, plural } from '@/content/names';
import { Link } from '@/i18n/navigation';
import { featuredIdentities } from '@/components/atlas/discovery-model';
import { selectCircuitCoverArtwork } from '@/components/circuit-layout-registry';
import styles from '@/components/atlas/catalogue.module.css';

export async function CircuitCatalogueFeatures({ fallback, locale }: { fallback: CatalogueEntity[]; locale: 'uk' | 'en' }) {
  const names = ['monaco', 'spa-francorchamps', 'suzuka'];
  const matches = await Promise.all(names.map(name => getData<CatalogueEntity>(`/api/circuits?q=${name}&limit=5`)));
  const selected = featuredIdentities(matches.map((rows, index) => rows.find(row => row.external_id === names[index])), fallback);
  const records = await Promise.all(selected.map(async entity => {
    const [profiles, layouts] = await Promise.all([
      getData<{ races: number; first_season: number | null; last_season: number | null }>(`/api/circuits/${entity.id}`),
      getData<{ external_layout_id: string; effective: boolean }>(`/api/circuits/${entity.id}/layouts`),
    ]);
    return { entity, profile: profiles[0], artwork: selectCircuitCoverArtwork(layouts) };
  }));
  const uk = locale === 'uk';
  return <section className={styles.features} data-testid="archive-features" aria-labelledby="circuit-catalogue-selection">
    <header className={kit.head}><h2 id="circuit-catalogue-selection">{uk ? 'Три різні характери' : 'Three different characters'}</h2></header>
    <div className={styles.featureGrid}>{records.map(({ entity, profile, artwork }) => <article key={entity.id} className={styles.feature}>
      {artwork && <Outline layout={artwork.layout_id} label={`${entity.name}, ${artwork.layout_id}`} />}
      <h3><Link href={`/circuits/${entity.id}`}>{circuitName(entity, locale)}</Link></h3>
      <p className={styles.featureYears}>{profile?.first_season ?? '—'}–{profile?.last_season ?? '—'}, {plural(profile?.races ?? 0, locale, ['гонка', 'гонки', 'гонок'], ['race', 'races'])}</p>
    </article>)}</div><p className={kit.caption}><OutlineCredit layouts={records.map(r => r.artwork?.layout_id)} locale={locale} /></p>
  </section>;
}
