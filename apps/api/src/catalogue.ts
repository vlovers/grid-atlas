import { BadRequestException } from '@nestjs/common';

export type CatalogueKind = 'drivers' | 'constructors' | 'circuits';
export type CatalogueQuery = { limit?: string; offset?: string; q?: string; from?: string; to?: string; place?: string; achievement?: string; sort?: string };

/** Every order ends with the name and the id, so that pages never overlap. */
const ORDERS: Record<string, string> = {
  name: '', races: 'races DESC,', wins: 'wins DESC,', titles: 'titles DESC NULLS LAST,',
  first: 'first_season ASC NULLS LAST,', last: 'last_season DESC NULLS LAST,',
};
const PLACE = { drivers: 'nationality', constructors: 'country', circuits: 'country' } as const;
const COLUMN = { drivers: 'driver_id', constructors: 'constructor_id' } as const;

function year(value: string | undefined, label: string): number | null {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !/^\d{4}$/.test(value)) throw new BadRequestException(label + ' must be a year');
  const n = Number(value);
  if (n < 1950 || n > 2100) throw new BadRequestException(label + ' out of bounds');
  return n;
}

function choice(value: string | undefined, allowed: readonly string[], label: string): string | null {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !allowed.includes(value)) throw new BadRequestException(`${label} must be one of: ${allowed.join(', ')}`);
  return value;
}

/** Titles count only final classifications: past seasons, and 2026 from the release that closed it. */
const titles = (column: string) => `(SELECT CASE WHEN COUNT(*) FILTER (WHERE (st.season_year < 2026 OR (st.season_year=2026 AND sr.release_tag='v2026.23.0')))=0 THEN NULL ELSE COUNT(DISTINCT st.season_year)
          FILTER (WHERE st.championship_won AND (st.season_year < 2026 OR (st.season_year=2026 AND sr.release_tag='v2026.23.0')))::int END
          FROM historical_championship_standings st JOIN source_releases sr ON sr.id=st.release_id WHERE st.${column}=x.id)`;

/**
 * One query for the three catalogues. Filters describe recorded facts only:
 * from/to: took part in a recorded race of those seasons; place: nationality or country as F1DB writes it;
 * achievement: at least one recorded win or one final title.
 */
export function catalogueQuery(kind: CatalogueKind, query: CatalogueQuery, limit: number, offset: number, ids: string[] | null) {
  const from = year(query.from, 'from'), to = year(query.to, 'to');
  if (from !== null && to !== null && from > to) throw new BadRequestException('from must not be later than to');
  const place = query.place;
  if (place !== undefined && (typeof place !== 'string' || !place.trim() || place.length > 100)) throw new BadRequestException('place must be a string of 1 to 100 characters');
  const people = kind !== 'circuits';
  const achievement = choice(query.achievement, people ? ['winner', 'champion'] : [], 'achievement');
  const sort = choice(query.sort, Object.keys(ORDERS).filter(o => people || !['wins', 'titles'].includes(o)), 'sort');
  const facts = people
    ? `SELECT rr.${COLUMN[kind]} AS id, COUNT(DISTINCT rr.race_id)::int AS races, COUNT(DISTINCT rr.race_id) FILTER (WHERE rr.position_number=1)::int AS wins,
        MIN(r.season_year) AS first_season, MAX(r.season_year) AS last_season, bool_or(r.season_year BETWEEN COALESCE($5,0) AND COALESCE($6,9999)) AS in_years
        FROM historical_race_results rr JOIN historical_races r ON r.id=rr.race_id GROUP BY 1`
    : `SELECT r.circuit_id AS id, COUNT(*)::int AS races, MIN(r.season_year) AS first_season, MAX(r.season_year) AS last_season,
        array_agg(DISTINCT r.season_year ORDER BY r.season_year) AS seasons,
        bool_or(r.season_year BETWEEN COALESCE($5,0) AND COALESCE($6,9999)) AS in_years FROM historical_races r GROUP BY 1`;
  const where = ['($3::bigint[] IS NULL OR x.id=ANY($3::bigint[]))', "($4::text IS NULL OR details.fields->>'" + PLACE[kind] + "'=$4)",
    '(($5::int IS NULL AND $6::int IS NULL) OR facts.in_years)'];
  if (achievement === 'winner') where.push('facts.wins > 0');
  if (achievement === 'champion') where.push(`${titles(COLUMN[kind as keyof typeof COLUMN])} > 0`);
  // a search keeps its relevance order unless the reader asks for another one
  const order = `${sort ? ORDERS[sort] : 'array_position($3::bigint[], entity_id),'} name COLLATE "C", entity_id`;
  const text = `WITH facts AS (${facts}), page AS (SELECT x.id AS entity_id, x.id::text AS id, x.display_name AS name, e.external_id,
      details.fields->>'common_name' AS common_name, details.fields->>'${PLACE[kind]}' AS ${PLACE[kind]},
      COALESCE(facts.races,0) AS races, ${people ? 'COALESCE(facts.wins,0) AS wins,' : ''} facts.first_season, facts.last_season${
      people ? `, ${titles(COLUMN[kind])} AS titles` : `, facts.seasons, (details.fields->>'latitude')::float8 AS latitude, (details.fields->>'longitude')::float8 AS longitude,
      (SELECT json_build_object('id', l.external_layout_id, 'length_km', l.length_km::text, 'turns', l.turns) FROM historical_races lr
        JOIN historical_race_circuit_facts lf ON lf.race_id=lr.id JOIN historical_circuit_layouts l ON l.id=lf.layout_id
        WHERE lr.circuit_id=x.id ORDER BY lr.season_year DESC, lr.round DESC LIMIT 1) AS last_layout`}
      FROM historical_${kind} x JOIN external_identities e ON e.id=x.external_identity_id
      LEFT JOIN historical_identity_details details ON details.external_identity_id=e.id
      LEFT JOIN facts ON facts.id=x.id WHERE ${where.join(' AND ')})
    SELECT (SELECT COUNT(*)::int FROM page) AS total, COALESCE((SELECT json_agg(to_jsonb(p) - 'entity_id' - 'n' ORDER BY p.n) FROM
      (SELECT page.*, row_number() OVER (ORDER BY ${order}) AS n FROM page ORDER BY ${order} LIMIT $1 OFFSET $2) p), '[]'::json) AS data`;
  return { text, values: [limit, offset, ids, place?.trim() ?? null, from, to] };
}
