import { circuitName, personName, raceTitle } from '../../apps/web/src/content/names';

type Row = { name: string; external_id?: string; common_name?: string | null };
/** The heading a reader sees: the known name, in Ukrainian where a form is approved. The full F1DB name stays among the identity facts. */
export const displayName = (kind: string, row: Row, locale: 'uk' | 'en'): string =>
  kind === 'drivers' ? personName(row, locale) : kind === 'circuits' ? circuitName({ ...row, external_id: row.external_id ?? null }, locale) : row.common_name ?? row.name;
/** The tools receive only full names; this is the name they show. */
export { knownName } from '../../apps/web/src/content/known-name';
export { raceTitle };
