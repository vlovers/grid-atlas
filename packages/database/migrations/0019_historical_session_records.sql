BEGIN;
-- Source snapshots supplement existing canonical race results, not new scoring
-- calculations. No rows means missing source coverage, not a zero or no session.
CREATE TABLE historical_race_session_records (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 release_id BIGINT NOT NULL REFERENCES source_releases(id) ON DELETE RESTRICT,
 race_id BIGINT NOT NULL REFERENCES historical_races(id) ON DELETE RESTRICT,
 collection TEXT NOT NULL CHECK (collection IN (
  'constructor-standings','driver-of-the-day-results','driver-standings',
  'fastest-laps','free-practice-1-results','free-practice-2-results',
  'free-practice-3-results','free-practice-4-results','pit-stops',
  'pre-qualifying-results','qualifying-1-results','qualifying-2-results',
  'qualifying-results','race-results','sprint-qualifying-results',
  'sprint-race-results','sprint-starting-grid-positions',
  'starting-grid-positions','warming-up-results')),
 position_display_order INTEGER NOT NULL CHECK (position_display_order > 0),
 driver_id BIGINT REFERENCES historical_drivers(id) ON DELETE RESTRICT,
 constructor_id BIGINT REFERENCES historical_constructors(id) ON DELETE RESTRICT,
 canonical_result_id BIGINT REFERENCES historical_race_results(id) ON DELETE RESTRICT,
 source_locator TEXT NOT NULL CHECK (length(btrim(source_locator)) > 0),
 content_hash TEXT NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
 source_payload JSONB NOT NULL CHECK (jsonb_typeof(source_payload)='object'),
 UNIQUE (release_id,race_id,collection,position_display_order),
 CHECK (driver_id IS NOT NULL OR constructor_id IS NOT NULL),
 CHECK ((collection='race-results') = (canonical_result_id IS NOT NULL))
);
CREATE INDEX historical_race_session_records_driver_idx
 ON historical_race_session_records(driver_id,race_id);
CREATE FUNCTION refuse_session_snapshot_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF NEW IS DISTINCT FROM OLD THEN
  RAISE EXCEPTION 'Race session source snapshots are immutable';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_session_snapshot BEFORE UPDATE ON historical_race_session_records
FOR EACH ROW EXECUTE FUNCTION refuse_session_snapshot_update();
-- If a curated canonical result slot changes identity, its former detail cannot
-- remain attached to it. Reimport will fail closed until identity is reconciled.
CREATE FUNCTION clear_session_detail_on_result_identity_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.race_id,NEW.position_display_order,NEW.driver_id,NEW.constructor_id)
 IS DISTINCT FROM ROW(OLD.race_id,OLD.position_display_order,OLD.driver_id,OLD.constructor_id) THEN
  DELETE FROM historical_race_session_records WHERE canonical_result_id=OLD.id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER result_session_detail_identity_invalidation
AFTER UPDATE OF race_id,position_display_order,driver_id,constructor_id
ON historical_race_results FOR EACH ROW
EXECUTE FUNCTION clear_session_detail_on_result_identity_change();
COMMENT ON TABLE historical_race_session_records IS
 'Pinned source records; JSON null, false, zero and missing keys remain distinct. Race-results supplements omitted time/grid/penalty fields on canonical_result_id. Fastest laps are per-driver fastest-lap records, not lap-by-lap timing. Source-reported standings are not recomputed championship totals.';
COMMIT;
