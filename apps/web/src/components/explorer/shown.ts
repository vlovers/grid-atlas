import { knownName } from '@/content/known-name';
import { type Locale } from '@/content/names';
import type { ExplorerGraph } from '@/lib/explorer-contract';
import type { TimeMachineComparison } from '@/lib/time-machine-contract';

/** The API answers with full names; a reader sees the known ones, as on every other page. Identities and counts are untouched. */
export const shownGraph = (graph: ExplorerGraph, locale: Locale): ExplorerGraph => ({ ...graph, nodes: graph.nodes.map(node => ({ ...node, name: knownName(node.type, node.name, locale) })) });
export function shownComparison(data: TimeMachineComparison, locale: Locale): TimeMachineComparison {
  const kind = data.focus.entity_type, rows = (list: TimeMachineComparison['added']) => list.map(row => ({ ...row, name: knownName(kind === 'driver' ? 'constructor' : 'driver', row.name, locale) }));
  return { ...data, focus: { ...data.focus, name: knownName(kind, data.focus.name, locale) }, added: rows(data.added), removed: rows(data.removed), unchanged: rows(data.unchanged) };
}
