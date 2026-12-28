import { BadRequestException, NotFoundException, Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { Pool } from 'pg';
import { catalogueQuery, type CatalogueKind, type CatalogueQuery } from './catalogue';
import { DB } from './tokens';
import { rankedIdentities, type SearchIdentity } from './search';

function integer(value: string | undefined, fallback: number, min: number, max: number, label: string): number {
  if (value === undefined) return fallback;
  if (!/^(0|[1-9][0-9]*)$/.test(value)) throw new BadRequestException(label + ' must be an integer');
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new BadRequestException(label + ' out of bounds');
  return n;
}

function searchTerm(value: string | undefined): string {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > 100) throw new BadRequestException('q must be a string of at most 100 characters');
  return value.trim();
}

@Controller()
export class HistoricalController {
  constructor(@Inject(DB) private readonly db: Pool) {}


  /** Small identity projection only; never load result or editorial bodies to search.
   * No cache: imports and name corrections are immediately visible. Stats stay page-bounded. */
  private async searchIds(kind: 'drivers' | 'constructors' | 'circuits', q: string) {
    if (!q) return null;
    const { rows } = await this.db.query<SearchIdentity>(`SELECT entity.id::text AS id,
      entity.display_name AS name, e.external_id, details.fields->>'full_name' AS full_name,
      details.fields->>'common_name' AS common_name, details.fields->>'previous_names' AS previous_names,
      details.fields->>'place_name' AS place_name
      FROM historical_${kind} entity JOIN external_identities e ON e.id=entity.external_identity_id
      LEFT JOIN historical_identity_details details ON details.external_identity_id=e.id`);
    return rankedIdentities(rows, q).map(row => row.id);
  }

  private async catalogue(kind: CatalogueKind, query: CatalogueQuery) {
    const limit = integer(query.limit, 50, 1, 100, 'limit');
    const offset = integer(query.offset, 0, 0, 100000, 'offset');
    const q = searchTerm(query.q);
    // refuse a wrong filter before the names are read for the search
    catalogueQuery(kind, query, limit, offset, null);
    const { rows } = await this.db.query(catalogueQuery(kind, query, limit, offset, await this.searchIds(kind, q)));
    return { data: rows[0].data, total: rows[0].total, limit, offset };
  }

  @Get('health')
  health() { return { status: 'ok' }; }


  @Get('search')
  async search(@Query('q') query?: string, @Query('limit') limit?: string, @Query('offset') offset?: string) {
    const q = searchTerm(query);
    const l = integer(limit, 50, 1, 100, 'limit');
    const o = integer(offset, 0, 0, 100000, 'offset');
    if (!q) return { data: [], limit: l, offset: o };
    const unions = ['drivers', 'constructors', 'circuits', 'entrants'].map(kind => `
      SELECT entity.id::text AS id, entity.display_name AS name, e.external_id,
        '${kind}' AS kind, details.fields->>'full_name' AS full_name,
        details.fields->>'common_name' AS common_name,
        details.fields->>'previous_names' AS previous_names, details.fields->>'place_name' AS place_name
      FROM historical_${kind} entity JOIN external_identities e ON e.id=entity.external_identity_id
      LEFT JOIN historical_identity_details details ON details.external_identity_id=e.id`);
    unions.push(`SELECT r.id::text, r.official_name, e.external_id, 'races',
      r.season_year::text || ' ' || r.official_name, NULL, NULL, NULL
      FROM historical_races r JOIN external_identities e ON e.id=r.external_identity_id`);
    unions.push(`SELECT year::text, year::text, year::text, 'seasons', NULL, NULL, NULL, NULL FROM historical_seasons`);
    const { rows } = await this.db.query<SearchIdentity & { kind: string }>(unions.join(' UNION ALL '));
    const ranked = rankedIdentities(rows, q).slice(o, o + l);
    return { data: ranked.map(row => ({ id: row.id, name: row.name, external_id: row.external_id, kind: row.kind })), limit: l, offset: o };
  }

  @Get('sources')
  async sources() {
    const { rows } = await this.db.query(`SELECT s.slug, s.homepage_url, s.attribution,
      r.release_tag, r.artifact_name, r.sha256 FROM source_releases r
      JOIN data_sources s ON s.id = r.source_id ORDER BY s.slug, r.created_at DESC, r.id DESC`);
    return { data: rows };
  }

  @Get('seasons')
  async seasons() {
    const { rows } = await this.db.query('SELECT year FROM historical_seasons ORDER BY year DESC');
    return { data: rows };
  }

  /** One line a season for the time scale: who won the title, with how many wins, and how many different winners there were. */
  @Get('seasons/summary')
  async seasonSummary() {
    const { rows } = await this.db.query(`WITH won AS (SELECT DISTINCT r.season_year, rr.driver_id, rr.race_id FROM historical_race_results rr
        JOIN historical_races r ON r.id=rr.race_id WHERE rr.position_number=1),
      title AS (SELECT st.season_year, st.driver_id FROM historical_championship_standings st JOIN source_releases sr ON sr.id=st.release_id
        WHERE st.entity_kind='driver' AND st.championship_won AND (st.season_year < 2026 OR (st.season_year=2026 AND sr.release_tag='v2026.23.0')))
      SELECT s.year, (SELECT COUNT(*)::int FROM historical_races r WHERE r.season_year=s.year) AS races,
        (SELECT COUNT(DISTINCT driver_id)::int FROM won WHERE won.season_year=s.year) AS winners,
        (SELECT COALESCE(json_agg(DISTINCT r.circuit_id::text) FILTER (WHERE r.circuit_id IS NOT NULL), '[]'::json) FROM historical_races r WHERE r.season_year=s.year) AS circuit_ids,
        d.id::text AS champion_id, d.display_name AS champion, e.external_id AS champion_external_id, who.fields->>'common_name' AS champion_common_name,
        CASE WHEN d.id IS NULL THEN NULL ELSE (SELECT COUNT(*)::int FROM won WHERE won.season_year=s.year AND won.driver_id=d.id) END AS champion_wins
      FROM historical_seasons s LEFT JOIN title ON title.season_year=s.year LEFT JOIN historical_drivers d ON d.id=title.driver_id
      LEFT JOIN external_identities e ON e.id=d.external_identity_id LEFT JOIN historical_identity_details who ON who.external_identity_id=e.id
      ORDER BY s.year`);
    return { data: rows };
  }

  @Get('seasons/:year')
  async season(@Param('year') year: string) {
    const y = integer(year, 1950, 1950, 2200, 'year');
    const { rows } = await this.db.query('SELECT year FROM historical_seasons WHERE year = $1', [y]);
    if (!rows.length) throw new NotFoundException('Season not found');
    return { data: rows };
  }

  @Get('seasons/:year/races')
  async races(@Param('year') year: string, @Query('limit') limit?: string, @Query('offset') offset?: string) {
    const y = integer(year, 1950, 1950, 2200, 'year');
    const l = integer(limit, 50, 1, 100, 'limit');
    const o = integer(offset, 0, 0, 100000, 'offset');
    const { rows } = await this.db.query(`SELECT r.id::text AS id, r.round, r.race_date::text, r.official_name,
      c.id::text AS circuit_id, c.display_name AS circuit_name, re.external_id, place.fields->>'common_name' AS circuit_common_name,
      place.fields->>'country' AS country, layout.external_layout_id, f.course_length_km::text AS course_length_km, f.laps,
      COALESCE((SELECT json_agg(json_build_object('driver_id', d.id::text, 'driver', d.display_name, 'driver_common_name', who.fields->>'common_name',
          'constructor_id', k.id::text, 'constructor', k.display_name, 'constructor_common_name', team.fields->>'common_name') ORDER BY rr.position_display_order)
        FROM historical_race_results rr JOIN historical_drivers d ON d.id=rr.driver_id JOIN historical_constructors k ON k.id=rr.constructor_id
        LEFT JOIN historical_identity_details who ON who.external_identity_id=d.external_identity_id
        LEFT JOIN historical_identity_details team ON team.external_identity_id=k.external_identity_id
        WHERE rr.race_id=r.id AND rr.position_number=1), '[]'::json) AS winners
      FROM historical_races r JOIN external_identities re ON re.id=r.external_identity_id
      LEFT JOIN historical_circuits c ON c.id = r.circuit_id
      LEFT JOIN historical_identity_details place ON place.external_identity_id=c.external_identity_id
      LEFT JOIN historical_race_circuit_facts f ON f.race_id=r.id LEFT JOIN historical_circuit_layouts layout ON layout.id=f.layout_id
      WHERE r.season_year = $1 ORDER BY r.round LIMIT $2 OFFSET $3`, [y, l, o]);
    return { data: rows, limit: l, offset: o };
  }

  /** Every classified or retired entry of a season with the points awarded in that race; sprint points are not race results. */
  @Get('seasons/:year/results')
  async seasonResults(@Param('year') year: string) {
    const y = integer(year, 1950, 1950, 2200, 'year');
    const { rows } = await this.db.query(`SELECT r.round, d.id::text AS driver_id, d.display_name AS driver, who.fields->>'common_name' AS driver_common_name,
      COALESCE(team.fields->>'common_name', k.display_name) AS constructor, rr.position_number, rr.position_text, rr.points::text AS points
      FROM historical_race_results rr JOIN historical_races r ON r.id=rr.race_id JOIN historical_drivers d ON d.id=rr.driver_id JOIN historical_constructors k ON k.id=rr.constructor_id
      LEFT JOIN historical_identity_details who ON who.external_identity_id=d.external_identity_id LEFT JOIN historical_identity_details team ON team.external_identity_id=k.external_identity_id
      WHERE r.season_year=$1 ORDER BY r.round, rr.position_display_order`, [y]);
    return { data: rows };
  }

  // F1DB's official-style season classification source rows, not sums of race points.
  // Classification finality follows the audited release on each row; never wall-clock time.
  @Get('seasons/:year/standings/:kind')
  async seasonStandings(@Param('year') year: string, @Param('kind') kind: string) {
    const y = integer(year, 1950, 1950, 2200, 'year');
    if (kind !== 'drivers' && kind !== 'constructors') {
      throw new BadRequestException('kind must be drivers or constructors');
    }
    const entity = kind === 'drivers' ? 'driver' : 'constructor';
    const { rows } = await this.db.query(`SELECT st.position_display_order, st.position_number,
      st.position_text, st.points::text AS championship_points, st.championship_won,
      COALESCE(d.id,c.id)::text AS entity_id,
      COALESCE(d.display_name,c.display_name) AS entity_name, who.fields->>'common_name' AS entity_common_name,
      st.engine_manufacturer_external_id, st.source_locator, sr.release_tag,
      sr.sha256 AS release_sha256, st.content_hash,
      CASE WHEN st.season_year < 2026 OR (st.season_year=2026 AND sr.release_tag='v2026.23.0') THEN 'source_reported_final' ELSE 'provisional' END AS classification_status
      FROM historical_championship_standings st
      JOIN source_releases sr ON sr.id=st.release_id
      LEFT JOIN historical_drivers d ON d.id=st.driver_id
      LEFT JOIN historical_constructors c ON c.id=st.constructor_id
      LEFT JOIN historical_identity_details who ON who.external_identity_id=COALESCE(d.external_identity_id,c.external_identity_id)
      WHERE st.season_year=$1 AND st.entity_kind=$2
      ORDER BY st.position_display_order`, [y, entity]);
    return { data: rows };
  }

  @Get('drivers/:id/championships')
  async driverChampionships(@Param('id') id: string) {
    return this.entityChampionships('driver', integer(id, 0, 1, 2147483647, 'id'));
  }

  @Get('constructors/:id/championships')
  async constructorChampionships(@Param('id') id: string) {
    return this.entityChampionships('constructor', integer(id, 0, 1, 2147483647, 'id'));
  }

  private async entityChampionships(kind: 'driver' | 'constructor', id: number) {
    const table = kind === 'driver' ? 'historical_drivers' : 'historical_constructors';
    const fk = kind === 'driver' ? 'driver_id' : 'constructor_id';
    const { rows: existence } = await this.db.query(`SELECT id FROM ${table} WHERE id=$1`, [id]);
    if (!existence.length) throw new NotFoundException('Entity not found');
    const { rows } = await this.db.query(`SELECT st.season_year AS year, st.position_display_order,
      st.position_number, st.position_text, st.points::text AS championship_points,
      st.championship_won, st.engine_manufacturer_external_id,
      st.source_locator, sr.release_tag, sr.sha256 AS release_sha256,
      st.content_hash,
      CASE WHEN st.season_year < 2026 OR (st.season_year=2026 AND sr.release_tag='v2026.23.0') THEN 'source_reported_final' ELSE 'provisional' END AS classification_status
      FROM historical_championship_standings st
      JOIN source_releases sr ON sr.id=st.release_id
      WHERE st.${fk}=$1 ORDER BY st.season_year DESC, st.position_display_order`, [id]);
    return { data: rows };
  }

  @Get('seasons/:year/lineups')
  async seasonLineups(@Param('year') year: string) {
    const y = integer(year, 1950, 1950, 2200, 'year');
    const { rows } = await this.db.query(`SELECT c.id::text AS constructor_id, c.display_name AS constructor_name,
      d.id::text AS driver_id, d.display_name AS driver_name,
      COUNT(DISTINCT rr.race_id)::int AS races,
      COUNT(*) FILTER (WHERE rr.position_number = 1)::int AS wins
      FROM historical_race_results rr
      JOIN historical_races r ON r.id = rr.race_id
      JOIN historical_constructors c ON c.id = rr.constructor_id
      JOIN historical_drivers d ON d.id = rr.driver_id
      WHERE r.season_year = $1
      GROUP BY c.id, c.display_name, d.id, d.display_name
      ORDER BY c.display_name COLLATE "C", d.display_name COLLATE "C"`, [y]);
    return { data: rows };
  }

  @Get('drivers')
  drivers(@Query() query: CatalogueQuery) { return this.catalogue('drivers', query); }

  @Get('drivers/:id')
  async driverProfile(@Param('id') id: string) {
    const driverId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT d.id::text AS id, d.display_name AS name, e.external_id,
      COUNT(rr.id)::int AS starts,
      COUNT(DISTINCT r.season_year)::int AS seasons,
      MIN(r.season_year) AS first_season,
      MAX(r.season_year) AS last_season,
      COUNT(*) FILTER (WHERE rr.position_number = 1)::int AS wins,
      COUNT(*) FILTER (WHERE rr.position_number BETWEEN 1 AND 3)::int AS podiums,
      SUM(rr.points)::text AS points,
      COUNT(rr.id) FILTER (WHERE rr.points IS NULL)::int AS points_missing
      FROM historical_drivers d
      JOIN external_identities e ON e.id = d.external_identity_id
      LEFT JOIN historical_race_results rr ON rr.driver_id = d.id
      LEFT JOIN historical_races r ON r.id = rr.race_id
      WHERE d.id = $1
      GROUP BY d.id, d.display_name, e.external_id`, [driverId]);
    if (!rows.length) throw new NotFoundException('Driver not found');
    return { data: rows };
  }

  @Get('drivers/:id/seasons')
  async driverSeasons(@Param('id') id: string) {
    const driverId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT r.season_year AS year,
      COUNT(rr.id)::int AS starts,
      COUNT(*) FILTER (WHERE rr.position_number = 1)::int AS wins,
      COUNT(*) FILTER (WHERE rr.position_number BETWEEN 1 AND 3)::int AS podiums,
      SUM(rr.points)::text AS points,
      COUNT(rr.id) FILTER (WHERE rr.points IS NULL)::int AS points_missing
      FROM historical_race_results rr
      JOIN historical_races r ON r.id = rr.race_id
      WHERE rr.driver_id = $1
      GROUP BY r.season_year ORDER BY r.season_year DESC`, [driverId]);
    return { data: rows };
  }

  /** Every recorded entry of a career in order; the page decides which rows are starts from position_text. */
  @Get('drivers/:id/entries')
  async driverEntries(@Param('id') id: string) {
    const driverId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT r.id::text AS race_id, re.external_id AS race_external_id, r.season_year, r.round, r.race_date::text, r.official_name,
      c.id::text AS circuit_id, c.display_name AS circuit_name, place.fields->>'common_name' AS circuit_common_name, layout.external_layout_id,
      k.id::text AS constructor_id, k.display_name AS constructor, team.fields->>'common_name' AS constructor_common_name,
      rr.position_number, rr.position_text, rr.laps, rr.reason_retired, rr.shared_car, rr.pole_position, rr.fastest_lap
      FROM historical_race_results rr JOIN historical_races r ON r.id=rr.race_id JOIN external_identities re ON re.id=r.external_identity_id
      JOIN historical_constructors k ON k.id=rr.constructor_id LEFT JOIN historical_identity_details team ON team.external_identity_id=k.external_identity_id
      LEFT JOIN historical_circuits c ON c.id=r.circuit_id LEFT JOIN historical_identity_details place ON place.external_identity_id=c.external_identity_id
      LEFT JOIN historical_race_circuit_facts f ON f.race_id=r.id LEFT JOIN historical_circuit_layouts layout ON layout.id=f.layout_id
      WHERE rr.driver_id=$1 ORDER BY r.season_year, r.round, rr.position_display_order`, [driverId]);
    return { data: rows };
  }

  /** Everyone who had an entry for the same constructor in the same race, with both sides counted over exactly those races. */
  @Get('drivers/:id/teammates')
  async teammates(@Param('id') id: string) {
    const driverId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`WITH line AS (SELECT rr.driver_id, rr.race_id, rr.constructor_id, bool_or(rr.position_number=1) AS win, bool_or(rr.position_number<=3) AS podium, bool_or(rr.pole_position) AS pole
          FROM historical_race_results rr WHERE rr.position_text NOT IN ('DNS','DNQ','DNPQ','DNP','EX') GROUP BY 1,2,3),
        pair AS (SELECT other.driver_id, own.race_id, bool_or(own.win) AS win, bool_or(own.podium) AS podium, bool_or(own.pole) AS pole, bool_or(other.win) AS other_win, bool_or(other.podium) AS other_podium, bool_or(other.pole) AS other_pole
          FROM line own JOIN line other ON other.race_id=own.race_id AND other.constructor_id=own.constructor_id AND other.driver_id<>own.driver_id WHERE own.driver_id=$1 GROUP BY 1,2)
      SELECT d.id::text AS driver_id, d.display_name AS driver, who.fields->>'common_name' AS driver_common_name, COUNT(*)::int AS races,
        array_agg(DISTINCT r.season_year ORDER BY r.season_year) AS seasons,
        COUNT(*) FILTER (WHERE win)::int AS wins, COUNT(*) FILTER (WHERE podium)::int AS podiums, COUNT(*) FILTER (WHERE pole)::int AS poles,
        COUNT(*) FILTER (WHERE other_win)::int AS other_wins, COUNT(*) FILTER (WHERE other_podium)::int AS other_podiums, COUNT(*) FILTER (WHERE other_pole)::int AS other_poles,
        (SELECT COUNT(DISTINCT st.season_year)::int FROM historical_championship_standings st JOIN source_releases sr ON sr.id=st.release_id
          WHERE st.driver_id=d.id AND st.championship_won AND (st.season_year<2026 OR sr.release_tag='v2026.23.0')) AS other_titles
      FROM pair JOIN historical_races r ON r.id=pair.race_id JOIN historical_drivers d ON d.id=pair.driver_id LEFT JOIN historical_identity_details who ON who.external_identity_id=d.external_identity_id
      GROUP BY d.id, d.display_name, who.fields ORDER BY races DESC, d.display_name COLLATE "C", d.id LIMIT 12`, [driverId]);
    return { data: rows };
  }

  @Get('drivers/:id/seasons/:year/results')
  async driverSeasonResults(@Param('id') id: string, @Param('year') year: string) {
    const driverId = integer(id, 0, 1, 2147483647, 'id');
    const seasonYear = integer(year, 1950, 1950, 2200, 'year');
    const { rows } = await this.db.query(`SELECT r.id::text AS race_id, r.round,
      r.race_date::text AS race_date, r.official_name AS race_name,
      c.id::text AS constructor_id, c.display_name AS constructor_name,
      rr.position_display_order, rr.position_number, rr.position_text,
      rr.points::text AS points, rr.driver_number, rr.laps, rr.reason_retired, rr.shared_car
      FROM historical_race_results rr
      JOIN historical_races r ON r.id = rr.race_id
      JOIN historical_constructors c ON c.id = rr.constructor_id
      WHERE rr.driver_id = $1 AND r.season_year = $2
      ORDER BY r.round, r.race_date NULLS LAST, r.id, rr.position_display_order, rr.id`,
      [driverId, seasonYear]);
    return { data: rows };
  }

  @Get('drivers/:id/teams')
  async driverTeams(@Param('id') id: string) {
    const driverId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT r.season_year AS year,
      c.id::text AS constructor_id, c.display_name AS constructor_name,
      COUNT(DISTINCT rr.race_id)::int AS races,
      COUNT(*) FILTER (WHERE rr.position_number = 1)::int AS wins
      FROM historical_race_results rr
      JOIN historical_races r ON r.id = rr.race_id
      JOIN historical_constructors c ON c.id = rr.constructor_id
      WHERE rr.driver_id = $1
      GROUP BY r.season_year, c.id, c.display_name
      ORDER BY r.season_year DESC, c.display_name COLLATE "C"`, [driverId]);
    return { data: rows };
  }

  @Get('lineage/network')
  async lineageNetwork() {
    const { rows } = await this.db.query(`SELECT 'constructor' AS entity_type,
      lc.id::text AS id, lc.subject_constructor_id::text AS subject_id,
      a.display_name AS subject_name, lc.object_constructor_id::text AS object_id,
      b.display_name AS object_name, lc.relation_type, lc.effective_year,
      lc.source_url, lc.source_title, lc.source_publisher
      FROM historical_lineage_claims lc
      JOIN historical_constructors a ON a.id = lc.subject_constructor_id
      JOIN historical_constructors b ON b.id = lc.object_constructor_id
      WHERE lc.review_status = 'verified'
      UNION ALL
      SELECT 'entrant' AS entity_type,
      ec.id::text AS id, ec.subject_entrant_id::text AS subject_id,
      a.display_name AS subject_name, ec.object_entrant_id::text AS object_id,
      b.display_name AS object_name, ec.relation_type, ec.effective_year,
      ec.source_url, ec.source_title, ec.source_publisher
      FROM historical_entrant_lineage_claims ec
      JOIN historical_entrants a ON a.id = ec.subject_entrant_id
      JOIN historical_entrants b ON b.id = ec.object_entrant_id
      WHERE ec.review_status = 'verified'
      ORDER BY effective_year NULLS LAST, entity_type, id
      LIMIT 500`);
    return { data: rows };
  }

  @Get('entrants/:id/lineage')
  async entrantLineage(@Param('id') id: string) {
    const entrantId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT lc.id::text AS id,
      lc.subject_entrant_id::text AS subject_id, source_team.display_name AS subject_name,
      lc.object_entrant_id::text AS object_id, target_team.display_name AS object_name,
      lc.relation_type, lc.effective_year, lc.source_url, lc.source_title,
      lc.source_publisher, lc.evidence_note
      FROM historical_entrant_lineage_claims lc
      JOIN historical_entrants source_team ON source_team.id = lc.subject_entrant_id
      JOIN historical_entrants target_team ON target_team.id = lc.object_entrant_id
      WHERE lc.review_status = 'verified'
        AND (lc.subject_entrant_id = $1 OR lc.object_entrant_id = $1)
      ORDER BY lc.effective_year NULLS LAST, lc.id`, [entrantId]);
    return { data: rows };
  }

  @Get('entrants/:id')
  async entrantProfile(@Param('id') id: string) {
    const entrantId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT e.id::text AS id, e.display_name AS name, x.external_id
      FROM historical_entrants e JOIN external_identities x ON x.id = e.external_identity_id
      WHERE e.id = $1`, [entrantId]);
    if (!rows.length) throw new NotFoundException('Entrant not found');
    return { data: rows };
  }

  @Get('constructors')
  constructors(@Query() query: CatalogueQuery) { return this.catalogue('constructors', query); }

  @Get('constructors/:id')
  async constructorProfile(@Param('id') id: string) {
    const constructorId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT c.id::text AS id, c.display_name AS name, e.external_id,
      COUNT(rr.id)::int AS result_entries,
      COUNT(DISTINCT rr.race_id)::int AS races,
      COUNT(DISTINCT r.season_year)::int AS seasons,
      MIN(r.season_year) AS first_season, MAX(r.season_year) AS last_season,
      COUNT(DISTINCT rr.race_id) FILTER (WHERE rr.position_number = 1)::int AS wins,
      COUNT(*) FILTER (WHERE rr.position_number BETWEEN 1 AND 3)::int AS podium_finishes,
      COUNT(*) FILTER (WHERE rr.pole_position)::int AS poles, COUNT(rr.pole_position)::int AS pole_flags_recorded,
      COUNT(DISTINCT rr.race_id) FILTER (WHERE rr.fastest_lap)::int AS fastest_laps,
      SUM(rr.points)::text AS driver_points,
      COUNT(rr.id) FILTER (WHERE rr.points IS NULL)::int AS points_missing
      FROM historical_constructors c
      JOIN external_identities e ON e.id = c.external_identity_id
      LEFT JOIN historical_race_results rr ON rr.constructor_id = c.id
      LEFT JOIN historical_races r ON r.id = rr.race_id
      WHERE c.id = $1
      GROUP BY c.id, c.display_name, e.external_id`, [constructorId]);
    if (!rows.length) throw new NotFoundException('Constructor not found');
    return { data: rows };
  }

  @Get('constructors/:id/lineage')
  async constructorLineage(@Param('id') id: string) {
    const constructorId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT lc.id::text AS id,
      lc.subject_constructor_id::text AS subject_id, source_team.display_name AS subject_name,
      lc.object_constructor_id::text AS object_id, target_team.display_name AS object_name,
      lc.relation_type, lc.effective_year, lc.source_url, lc.source_title,
      lc.source_publisher, lc.evidence_note
      FROM historical_lineage_claims lc
      JOIN historical_constructors source_team ON source_team.id = lc.subject_constructor_id
      JOIN historical_constructors target_team ON target_team.id = lc.object_constructor_id
      WHERE lc.review_status = 'verified'
        AND (lc.subject_constructor_id = $1 OR lc.object_constructor_id = $1)
      ORDER BY lc.effective_year NULLS LAST, lc.id`, [constructorId]);
    return { data: rows };
  }

  @Get('constructors/:id/seasons')
  async constructorSeasons(@Param('id') id: string) {
    const constructorId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT r.season_year AS year,
      COUNT(DISTINCT rr.race_id)::int AS races,
      COUNT(DISTINCT rr.race_id) FILTER (WHERE rr.position_number = 1)::int AS wins,
      COUNT(*) FILTER (WHERE rr.position_number BETWEEN 1 AND 3)::int AS podium_finishes,
      SUM(rr.points)::text AS driver_points,
      COUNT(rr.id) FILTER (WHERE rr.points IS NULL)::int AS points_missing
      FROM historical_race_results rr
      JOIN historical_races r ON r.id = rr.race_id
      WHERE rr.constructor_id = $1
      GROUP BY r.season_year ORDER BY r.season_year DESC`, [constructorId]);
    return { data: rows };
  }

  @Get('constructors/:id/seasons/:year/drivers')
  async constructorSeasonDrivers(@Param('id') id: string, @Param('year') year: string) {
    const constructorId = integer(id, 0, 1, 2147483647, 'id');
    const seasonYear = integer(year, 1950, 1950, 2200, 'year');
    const { rows } = await this.db.query(`SELECT d.id::text AS driver_id, d.display_name AS driver_name,
      COUNT(DISTINCT rr.race_id)::int AS races,
      COUNT(DISTINCT rr.race_id) FILTER (WHERE rr.position_number = 1)::int AS wins
      FROM historical_race_results rr
      JOIN historical_races r ON r.id = rr.race_id
      JOIN historical_drivers d ON d.id = rr.driver_id
      WHERE rr.constructor_id = $1 AND r.season_year = $2
      GROUP BY d.id, d.display_name ORDER BY races DESC, d.display_name COLLATE "C", d.id`,
      [constructorId, seasonYear]);
    return { data: rows };
  }

  @Get('circuits')
  circuits(@Query() query: CatalogueQuery) { return this.catalogue('circuits', query); }

  @Get('circuits/:id')
  async circuitProfile(@Param('id') id: string) {
    const circuitId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT c.id::text AS id, c.display_name AS name, e.external_id,
      COUNT(r.id)::int AS races, MIN(r.season_year) AS first_season, MAX(r.season_year) AS last_season
      FROM historical_circuits c JOIN external_identities e ON e.id = c.external_identity_id
      LEFT JOIN historical_races r ON r.circuit_id = c.id
      WHERE c.id = $1 GROUP BY c.id, c.display_name, e.external_id`, [circuitId]);
    if (!rows.length) throw new NotFoundException('Circuit not found');
    return { data: rows };
  }

  @Get('circuits/:id/layouts')
  async circuitLayouts(@Param('id') id: string) {
    const circuitId = integer(id, 0, 1, 2147483647, 'id');
    const { rows: found } = await this.db.query('SELECT id FROM historical_circuits WHERE id=$1', [circuitId]);
    if (!found.length) throw new NotFoundException('Circuit not found');
    const { rows } = await this.db.query(`SELECT l.id::text AS id, l.external_layout_id,
      l.effective, l.length_km::text, l.turns, l.source_locator,
      sr.release_tag, sr.sha256 AS release_sha256, l.content_hash,
      COUNT(f.race_id)::int AS linked_races,
      MIN(r.season_year) AS first_recorded_year, MAX(r.season_year) AS last_recorded_year
      FROM historical_circuit_layouts l
      JOIN source_releases sr ON sr.id=l.release_id
      LEFT JOIN historical_race_circuit_facts f ON f.layout_id=l.id
      LEFT JOIN historical_races r ON r.id=f.race_id
      WHERE l.circuit_id=$1
      GROUP BY l.id,sr.release_tag,sr.sha256
      ORDER BY MAX(r.season_year) DESC NULLS LAST,l.external_layout_id`, [circuitId]);
    return { data: rows };
  }

  @Get('circuits/:id/technical-history')
  async circuitTechnicalHistory(@Param('id') id: string) {
    const circuitId = integer(id, 0, 1, 2147483647, 'id');
    const { rows: found } = await this.db.query('SELECT id FROM historical_circuits WHERE id=$1', [circuitId]);
    if (!found.length) throw new NotFoundException('Circuit not found');
    const { rows } = await this.db.query(`SELECT r.id::text AS race_id, ei.external_id AS external_race_id,
      r.season_year, r.round, r.official_name AS race_name,
      f.layout_id::text, l.external_layout_id, f.course_length_km::text,
      f.turns, f.laps, f.distance_km::text, f.scheduled_laps,
      f.scheduled_distance_km::text, f.direction,
      f.source_locator, sr.release_tag, sr.sha256 AS release_sha256, f.content_hash
      FROM historical_races r JOIN historical_race_circuit_facts f ON f.race_id=r.id
      LEFT JOIN external_identities ei ON ei.id=r.external_identity_id AND ei.entity_kind='race'
      LEFT JOIN historical_circuit_layouts l ON l.id=f.layout_id
      JOIN source_releases sr ON sr.id=f.release_id
      WHERE r.circuit_id=$1
      ORDER BY r.season_year DESC,r.round DESC,r.id DESC`, [circuitId]);
    return { data: rows };
  }

  @Get('circuits/:id/history')
  async circuitHistory(@Param('id') id: string) {
    const circuitId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT r.id::text AS race_id, r.season_year,
      r.round, r.race_date::text AS race_date, r.official_name AS race_name,
      COUNT(DISTINCT rr.driver_id)::int AS recorded_drivers,
      COUNT(DISTINCT rr.constructor_id)::int AS recorded_constructors,
      COUNT(DISTINCT rr.driver_id) FILTER (WHERE rr.position_number = 1)::int AS winner_entries,
      COUNT(rr.id)::int AS result_entries,
      COUNT(rr.pole_position)::int AS pole_flags_recorded,
      COUNT(rr.fastest_lap)::int AS fastest_lap_flags_recorded,
      COALESCE(json_agg(DISTINCT jsonb_build_object(
        'driver_id', d.id::text, 'driver_name', d.display_name, 'driver_common_name', who.fields->>'common_name',
        'constructor_id', c.id::text, 'constructor_name', c.display_name, 'constructor_common_name', team.fields->>'common_name'
      )) FILTER (WHERE rr.pole_position IS TRUE), '[]'::json) AS pole_sitters,
      COALESCE(json_agg(DISTINCT jsonb_build_object(
        'driver_id', d.id::text, 'driver_name', d.display_name, 'driver_common_name', who.fields->>'common_name',
        'constructor_id', c.id::text, 'constructor_name', c.display_name, 'constructor_common_name', team.fields->>'common_name'
      )) FILTER (WHERE rr.fastest_lap IS TRUE), '[]'::json) AS fastest_lap_drivers,
      COALESCE(jsonb_agg(DISTINCT jsonb_build_object(
        'source_locator', rr.flags_source_locator, 'content_hash', rr.flags_content_hash,
        'release_tag', flags_release.release_tag, 'release_sha256', flags_release.sha256
      )) FILTER (WHERE rr.flags_release_id IS NOT NULL AND
        (rr.pole_position IS TRUE OR rr.fastest_lap IS TRUE)), '[]'::jsonb) AS classification_sources,
      COALESCE(json_agg(DISTINCT jsonb_build_object(
        'driver_id', d.id::text, 'driver_name', d.display_name, 'driver_common_name', who.fields->>'common_name',
        'constructor_id', c.id::text, 'constructor_name', c.display_name, 'constructor_common_name', team.fields->>'common_name'
      )) FILTER (WHERE rr.position_number = 1), '[]'::json) AS winners
      FROM historical_races r
      LEFT JOIN historical_race_results rr ON rr.race_id = r.id
      LEFT JOIN source_releases flags_release ON flags_release.id=rr.flags_release_id
      LEFT JOIN historical_drivers d ON d.id = rr.driver_id
      LEFT JOIN historical_constructors c ON c.id = rr.constructor_id
      LEFT JOIN historical_identity_details who ON who.external_identity_id = d.external_identity_id
      LEFT JOIN historical_identity_details team ON team.external_identity_id = c.external_identity_id
      WHERE r.circuit_id = $1
      GROUP BY r.id, r.season_year, r.round, r.race_date, r.official_name
      ORDER BY r.season_year DESC, r.round DESC, r.id DESC`, [circuitId]);
    return { data: rows };
  }

  @Get('circuits/:id/races')
  async circuitRaces(@Param('id') id: string, @Query('limit') limit?: string, @Query('offset') offset?: string) {
    const circuitId = integer(id, 0, 1, 2147483647, 'id');
    const l = integer(limit, 50, 1, 100, 'limit');
    const o = integer(offset, 0, 0, 100000, 'offset');
    const { rows } = await this.db.query(`SELECT r.id::text AS id, r.season_year, r.round,
      r.race_date::text, r.official_name FROM historical_races r
      WHERE r.circuit_id = $1 ORDER BY r.season_year DESC, r.round DESC LIMIT $2 OFFSET $3`, [circuitId, l, o]);
    return { data: rows, limit: l, offset: o };
  }

  @Get('races/:id')
  async raceProfile(@Param('id') id: string) {
    const raceId = integer(id, 0, 1, 2147483647, 'id');
    const { rows } = await this.db.query(`SELECT r.id::text AS id, r.season_year, r.round,
      r.race_date::text, r.official_name, c.id::text AS circuit_id, c.display_name AS circuit_name,
      e.external_id, place.fields->>'common_name' AS circuit_common_name, place.fields->>'country' AS country, ce.external_id AS circuit_external_id,
      layout.external_layout_id, f.course_length_km::text AS course_length_km, f.turns, f.laps, f.distance_km::text AS distance_km
      FROM historical_races r
      JOIN external_identities e ON e.id = r.external_identity_id
      LEFT JOIN historical_circuits c ON c.id = r.circuit_id LEFT JOIN external_identities ce ON ce.id = c.external_identity_id
      LEFT JOIN historical_identity_details place ON place.external_identity_id = c.external_identity_id
      LEFT JOIN historical_race_circuit_facts f ON f.race_id = r.id LEFT JOIN historical_circuit_layouts layout ON layout.id = f.layout_id
      WHERE r.id = $1`, [raceId]);
    if (!rows.length) throw new NotFoundException('Race not found');
    return { data: rows };
  }

  @Get('races/:id/results')
  async results(@Param('id') id: string, @Query('limit') limit?: string, @Query('offset') offset?: string) {
    const race = integer(id, 0, 1, 2147483647, 'id');
    const l = integer(limit, 50, 1, 100, 'limit');
    const o = integer(offset, 0, 0, 100000, 'offset');
    const { rows } = await this.db.query(`SELECT rr.position_display_order, rr.position_number, rr.position_text,
      d.id::text AS driver_id, d.display_name AS driver,
      c.id::text AS constructor_id, c.display_name AS constructor, rr.points::text AS points,
      rr.laps, rr.reason_retired, rr.shared_car, rr.pole_position, rr.fastest_lap,
      person.fields->>'common_name' AS driver_common_name, team.fields->>'common_name' AS constructor_common_name
      FROM historical_race_results rr
      JOIN historical_drivers d ON d.id = rr.driver_id
      JOIN historical_constructors c ON c.id = rr.constructor_id
      LEFT JOIN historical_identity_details person ON person.external_identity_id = d.external_identity_id
      LEFT JOIN historical_identity_details team ON team.external_identity_id = c.external_identity_id
      WHERE rr.race_id = $1 ORDER BY rr.position_display_order LIMIT $2 OFFSET $3`, [race, l, o]);
    return { data: rows, limit: l, offset: o };
  }
}
