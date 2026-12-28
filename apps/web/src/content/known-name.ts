import common from './common-names.json';
import { personName, type Locale } from './names';

/** The name a reader knows, for an answer that carries only the full name of the archive. An unknown or shared full name stays as it is. */
export const knownName = (kind: 'driver' | 'constructor', name: string, locale: Locale): string => {
  const short = (common as Record<string, Record<string, string>>)[kind][name];
  return kind === 'driver' ? personName({ name, common_name: short ?? name }, locale) : short ?? name;
};
