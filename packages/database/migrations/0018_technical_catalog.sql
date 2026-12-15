-- Source-reported technical identities and observed result associations.
-- No public editorial approval or timeless engineering specification is inferred.
BEGIN;
CREATE TABLE historical_technical_entities (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 external_identity_id BIGINT NOT NULL REFERENCES external_identities(id) ON DELETE RESTRICT,
 release_id BIGINT NOT NULL REFERENCES source_releases(id) ON DELETE RESTRICT,
 entity_kind TEXT NOT NULL CHECK (entity_kind IN ('chassis','engine','engine_manufacturer','tyre_manufacturer')),
 display_name TEXT NOT NULL CHECK (length(btrim(display_name)) > 0),
 manufacturer_id BIGINT REFERENCES historical_technical_entities(id) ON DELETE RESTRICT,
 constructor_id BIGINT REFERENCES historical_constructors(id) ON DELETE RESTRICT,
 source_locator TEXT NOT NULL CHECK (length(btrim(source_locator)) > 0),
 content_hash TEXT NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
 source_payload JSONB NOT NULL CHECK (jsonb_typeof(source_payload)='object'),
 UNIQUE (external_identity_id,release_id),
 UNIQUE (id,release_id)
);
CREATE TABLE historical_result_technical_associations (
 result_id BIGINT NOT NULL REFERENCES historical_race_results(id) ON DELETE RESTRICT,
 release_id BIGINT NOT NULL REFERENCES source_releases(id) ON DELETE RESTRICT,
 chassis_id BIGINT,
 engine_id BIGINT,
 engine_manufacturer_id BIGINT,
 tyre_manufacturer_id BIGINT,
 source_locator TEXT NOT NULL CHECK (length(btrim(source_locator)) > 0),
 content_hash TEXT NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
 PRIMARY KEY (result_id,release_id),
 FOREIGN KEY (chassis_id,release_id) REFERENCES historical_technical_entities(id,release_id) ON DELETE RESTRICT,
 FOREIGN KEY (engine_id,release_id) REFERENCES historical_technical_entities(id,release_id) ON DELETE RESTRICT,
 FOREIGN KEY (engine_manufacturer_id,release_id) REFERENCES historical_technical_entities(id,release_id) ON DELETE RESTRICT,
 FOREIGN KEY (tyre_manufacturer_id,release_id) REFERENCES historical_technical_entities(id,release_id) ON DELETE RESTRICT
);
CREATE INDEX historical_technical_chassis_result_idx ON historical_result_technical_associations(chassis_id);
CREATE INDEX historical_technical_engine_result_idx ON historical_result_technical_associations(engine_id);
-- Seasonal source records do not identify the chassis or engine at a given race.
CREATE TABLE historical_season_technical_associations (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 release_id BIGINT NOT NULL REFERENCES source_releases(id) ON DELETE RESTRICT,
 season_year INTEGER NOT NULL REFERENCES historical_seasons(year) ON DELETE RESTRICT,
 entrant_id BIGINT NOT NULL REFERENCES historical_entrants(id) ON DELETE RESTRICT,
 constructor_id BIGINT NOT NULL REFERENCES historical_constructors(id) ON DELETE RESTRICT,
 technical_entity_id BIGINT NOT NULL,
 engine_manufacturer_id BIGINT NOT NULL,
 source_locator TEXT NOT NULL,
 content_hash TEXT NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
 source_payload JSONB NOT NULL,
 UNIQUE(release_id,source_locator),
 FOREIGN KEY (technical_entity_id,release_id) REFERENCES historical_technical_entities(id,release_id) ON DELETE RESTRICT,
 FOREIGN KEY (engine_manufacturer_id,release_id) REFERENCES historical_technical_entities(id,release_id) ON DELETE RESTRICT
);
-- Research assertions retain version/period/conditions, including explicit unknowns.
-- This table has no approval flag and is not a public publication route.
CREATE TABLE technical_specification_assertions (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 assertion_key TEXT NOT NULL UNIQUE CHECK (assertion_key ~ '^[0-9a-f]{64}$'),
 technical_entity_id BIGINT NOT NULL REFERENCES historical_technical_entities(id) ON DELETE RESTRICT,
 property TEXT NOT NULL CHECK (property IN ('architecture','displacement','power','mass','length','width','height','wheelbase','aspiration','hybrid_system','gearbox','designer','technical_feature','predecessor','successor')),
 value JSONB,
 unit TEXT,
 variant TEXT NOT NULL CHECK (length(btrim(variant)) > 0),
 valid_from_year INTEGER NOT NULL CHECK (valid_from_year BETWEEN 1900 AND 2200),
 valid_to_year INTEGER NOT NULL CHECK (valid_to_year BETWEEN valid_from_year AND 2200),
 conditions TEXT NOT NULL CHECK (length(btrim(conditions)) > 0),
 source_url TEXT NOT NULL CHECK (source_url ~ '^https://'),
 source_locator TEXT NOT NULL CHECK (length(btrim(source_locator)) > 0),
 retrieved_on DATE NOT NULL,
 evidence_sha256 TEXT NOT NULL CHECK (evidence_sha256 ~ '^[0-9a-f]{64}$'),
 CHECK (property NOT IN ('displacement','power','mass','length','width','height','wheelbase') OR value IS NULL OR (jsonb_typeof(value)='number' AND unit IS NOT NULL AND length(btrim(unit))>0))
);
-- Guard kind/source consistency as well as numeric foreign keys.
CREATE FUNCTION validate_technical_entity_links() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND ROW(NEW.external_identity_id,NEW.release_id,NEW.entity_kind,NEW.display_name,NEW.source_locator,NEW.content_hash,NEW.source_payload) IS DISTINCT FROM ROW(OLD.external_identity_id,OLD.release_id,OLD.entity_kind,OLD.display_name,OLD.source_locator,OLD.content_hash,OLD.source_payload) THEN RAISE EXCEPTION 'Technical source snapshots are immutable'; END IF;
 IF NOT EXISTS (SELECT 1 FROM external_identities e JOIN source_releases r ON r.source_id=e.source_id
   WHERE e.id=NEW.external_identity_id AND e.entity_kind=NEW.entity_kind AND r.id=NEW.release_id) THEN
   RAISE EXCEPTION 'Technical identity kind/source mismatch';
 END IF;
 IF NEW.manufacturer_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM historical_technical_entities t
   WHERE t.id=NEW.manufacturer_id AND t.release_id=NEW.release_id AND t.entity_kind='engine_manufacturer') THEN
   RAISE EXCEPTION 'Technical manufacturer kind/release mismatch';
 END IF;
 IF NEW.constructor_id IS NOT NULL AND NEW.entity_kind<>'chassis' THEN RAISE EXCEPTION 'Only chassis carry constructor'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER technical_entity_links BEFORE INSERT OR UPDATE ON historical_technical_entities
FOR EACH ROW EXECUTE FUNCTION validate_technical_entity_links();
CREATE FUNCTION validate_result_technical_kinds() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ids BIGINT[] := ARRAY[NEW.chassis_id,NEW.engine_id,NEW.engine_manufacturer_id,NEW.tyre_manufacturer_id];
 kinds TEXT[] := ARRAY['chassis','engine','engine_manufacturer','tyre_manufacturer'];
 i INTEGER;
BEGIN
 FOR i IN 1..4 LOOP
  IF ids[i] IS NOT NULL AND NOT EXISTS (SELECT 1 FROM historical_technical_entities t
   WHERE t.id=ids[i] AND t.release_id=NEW.release_id AND t.entity_kind=kinds[i]) THEN
   RAISE EXCEPTION 'Result technical kind/release mismatch';
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER result_technical_kinds BEFORE INSERT OR UPDATE ON historical_result_technical_associations
FOR EACH ROW EXECUTE FUNCTION validate_result_technical_kinds();
CREATE FUNCTION validate_season_technical_kinds() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM historical_technical_entities t WHERE t.id=NEW.technical_entity_id
   AND t.release_id=NEW.release_id AND t.entity_kind IN ('chassis','engine','tyre_manufacturer'))
 OR NOT EXISTS (SELECT 1 FROM historical_technical_entities t WHERE t.id=NEW.engine_manufacturer_id
   AND t.release_id=NEW.release_id AND t.entity_kind='engine_manufacturer') THEN
   RAISE EXCEPTION 'Season technical kind/release mismatch';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER season_technical_kinds BEFORE INSERT OR UPDATE ON historical_season_technical_associations
FOR EACH ROW EXECUTE FUNCTION validate_season_technical_kinds();
-- A curated result-identity change cannot retain a former subject's fitment.
CREATE FUNCTION clear_result_technical_on_identity_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.race_id,NEW.position_display_order,NEW.driver_id,NEW.constructor_id)
 IS DISTINCT FROM ROW(OLD.race_id,OLD.position_display_order,OLD.driver_id,OLD.constructor_id) THEN
  DELETE FROM historical_result_technical_associations WHERE result_id=OLD.id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER result_technical_identity_invalidation AFTER UPDATE OF race_id,position_display_order,driver_id,constructor_id
ON historical_race_results FOR EACH ROW EXECUTE FUNCTION clear_result_technical_on_identity_change();
COMMENT ON TABLE historical_technical_entities IS 'Release-scoped F1DB snapshots. source_payload preserves original names and nullable source fields; usage is derived only from linked observed results.';
COMMENT ON TABLE historical_result_technical_associations IS 'Exact race-result associations, including shared-car and non-start result records. Not driver contracts or official start counts.';
COMMENT ON TABLE technical_specification_assertions IS 'Unapproved research facts with explicit variant, time applicability, evidence, units and conditions; NULL value means unknown, never zero.';
COMMIT;
