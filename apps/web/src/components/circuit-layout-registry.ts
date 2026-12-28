import manifest from './circuit-layout-manifest.json' with { type: 'json' };
import record from './circuit-outline-rights.json' with { type: 'json' };
export type CircuitArtwork = {layout_id:string;path:string;source_url:string;source_git_blob_sha:string;author:string;license:string;transform:string};
export type OutlineRights = { decision: { status: string; decided_by: string; decided_on: string }; author: string; license: string;
  origin: { repository: string }; files: Record<string, { git_blob_sha: string; shape_overlap: number } | undefined> };
const SAME_PICTURE = .95;

/**
 * The only way a circuit outline reaches a page. The owner's decision covers files whose origin is confirmed one by one:
 * the exact bytes of the pinned F1DB tree, and the same picture in the author's own repository. Anything else stays hidden.
 */
export function confirmedOutlines(assets: readonly CircuitArtwork[], rights: OutlineRights): Map<string, CircuitArtwork> {
  if (rights.decision.status !== 'approved' || !rights.decision.decided_by || !/^\d{4}-\d{2}-\d{2}$/.test(rights.decision.decided_on)) return new Map();
  return new Map(assets.filter(asset => {
    const file = Object.hasOwn(rights.files, asset.layout_id) ? rights.files[asset.layout_id] : undefined;
    return file && file.git_blob_sha === asset.source_git_blob_sha && file.shape_overlap >= SAME_PICTURE &&
      asset.author === rights.author && asset.license === rights.license && asset.path === `/circuit-layouts/${asset.layout_id}.svg`;
  }).map(asset => [asset.layout_id, asset]));
}
export const CIRCUIT_ARTWORK = confirmedOutlines(manifest as CircuitArtwork[], record as OutlineRights);

/** Select only artwork for a layout actually returned by the circuit API.
 * An effective layout wins; otherwise use the first sourced historical layout.
 * Never synthesize geometry or use artwork for an unrelated circuit.
 */
export function selectCircuitCoverArtwork(
  layouts: readonly { external_layout_id: string; effective: boolean }[],
): CircuitArtwork | null {
  const eligible = layouts
    .map(layout => ({ layout, artwork: CIRCUIT_ARTWORK.get(layout.external_layout_id) }))
    .filter((entry): entry is { layout: { external_layout_id: string; effective: boolean }; artwork: CircuitArtwork } => Boolean(entry.artwork));
  return (eligible.find(entry => entry.layout.effective) ?? eligible[0])?.artwork ?? null;
}
