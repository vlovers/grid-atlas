import index from './circuit-corners/index.json';
import { readCornerBundle, type CornerBundle } from './circuit-corner-bundle';

export const hasCornerExplorer = (circuitId: string) => (index as string[]).includes(circuitId);

/** `null` until every sentence about the circuit has passed its check. */
export async function cornerBundleFor(circuitId: string): Promise<CornerBundle | null> {
  if (!hasCornerExplorer(circuitId)) return null;
  try { return readCornerBundle((await import(`./circuit-corners/${circuitId}.json`)).default, circuitId); } catch { return null; }
}
