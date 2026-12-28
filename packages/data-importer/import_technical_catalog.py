#!/usr/bin/env python3
"""Checksum-verified technical catalogue. Seasonal links never imply race fitment.

No public article or technical assertion approval is created. Exact source JSON
preserves nullable fields and the source's own units (engine capacity: litres).
"""
import argparse
import collections
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import zipfile

from import_seasons import ASSET, RELEASE, verified_seasons

COLLECTIONS = {
    'chassis': 'f1db-chassis.json', 'engine': 'f1db-engines.json',
    'engine_manufacturer': 'f1db-engine-manufacturers.json',
    'tyre_manufacturer': 'f1db-tyre-manufacturers.json',
}
LINKS = {'chassis': 'chassisId', 'engine': 'engineId', 'tyre_manufacturer': 'tyreManufacturerId'}


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False)


def content_hash(value):
    return hashlib.sha256(canonical(value).encode()).hexdigest()


def read_catalog(archive, checksums):
    _, digest = verified_seasons(archive, checksums)
    with zipfile.ZipFile(archive) as bundle:
        def read(filename):
            names = [n for n in bundle.namelist() if Path(n).name == filename]
            if len(names) != 1:
                raise ValueError(f'Expected exactly one {filename}')
            rows = json.loads(bundle.read(names[0]))
            if not isinstance(rows, list) or not rows or any(not isinstance(r, dict) for r in rows):
                raise ValueError(f'Invalid collection {filename}')
            return rows
        entities, known = [], {}
        for kind, filename in COLLECTIONS.items():
            known[kind] = set()
            for row in read(filename):
                key = row.get('id')
                name = row.get('fullName', row.get('name'))
                if not isinstance(key, str) or not key.strip() or key in known[kind] or not isinstance(name, str) or not name.strip():
                    raise ValueError(f'Invalid/duplicate {kind} identity: {key}')
                known[kind].add(key)
                entities.append((kind, key, name, f'{filename}#id={key}', content_hash(row), canonical(row)))
        for kind, _, _, _, _, payload in entities:
            row = json.loads(payload)
            if kind == 'engine' and row.get('engineManufacturerId') not in known['engine_manufacturer']:
                raise ValueError('Unknown engine manufacturer')
        seasonal = []
        for kind, field in LINKS.items():
            filename = f'f1db-seasons-entrants-{kind.replace("_", "-")}'+('.json' if kind == 'chassis' else 's.json')
            seen = set()
            for i, row in enumerate(read(filename)):
                key = (row.get('year'), row.get('entrantId'), row.get('constructorId'), row.get('engineManufacturerId'), row.get(field))
                if key in seen or row.get(field) not in known[kind] or row.get('engineManufacturerId') not in known['engine_manufacturer'] or type(row.get('year')) is not int:
                    raise ValueError(f'Invalid/duplicate seasonal association: {key}')
                seen.add(key)
                seasonal.append((kind, field, f'{filename}#/{i}', content_hash(row), canonical(row)))
        results = []
        seen = set()
        for row in read('f1db-races-race-results.json'):
            key = (row.get('raceId'), row.get('positionDisplayOrder'))
            if key in seen or any(type(v) is not int or v < 1 for v in key):
                raise ValueError(f'Invalid/duplicate result: {key}')
            seen.add(key)
            for field, kind in [('engineManufacturerId', 'engine_manufacturer'), ('tyreManufacturerId', 'tyre_manufacturer')]:
                if row.get(field) is not None and row[field] not in known[kind]:
                    raise ValueError(f'Unknown result {field}')
            results.append((f'f1db-races-race-results.json#raceId={key[0]}&positionDisplayOrder={key[1]}', content_hash(row), canonical(row)))
    return {'entities': entities, 'seasonal': seasonal, 'results': results}, digest


def copy_rows(table, columns, rows):
    buf = io.StringIO(newline='')
    csv.writer(buf, lineterminator='\n').writerows(rows)
    return f'COPY {table}({columns}) FROM STDIN WITH (FORMAT csv);\n{buf.getvalue()}\\.\n'


def build_sql(data, digest):
    if len(digest) != 64 or any(c not in '0123456789abcdef' for c in digest):
        raise ValueError('Invalid archive checksum')
    stage = copy_rows('tech_stage', 'kind,external_id,name,locator,hash,payload', data['entities'])
    stage += copy_rows('season_tech_stage', 'kind,field,locator,hash,payload', data['seasonal'])
    stage += copy_rows('result_tech_stage', 'locator,hash,payload', data['results'])
    return f"""\\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(17021951);
CREATE TEMP TABLE tech_release ON COMMIT DROP AS
 SELECT r.id,r.source_id FROM source_releases r JOIN data_sources s ON s.id=r.source_id
 WHERE s.slug='f1db' AND r.release_tag='{RELEASE}' AND r.artifact_name='{ASSET}' AND r.sha256='{digest}';
DO $$ BEGIN IF (SELECT count(*) FROM tech_release) <> 1 THEN RAISE EXCEPTION 'Import exact pinned source release first'; END IF; END $$;
CREATE TEMP TABLE tech_stage(kind TEXT,external_id TEXT,name TEXT,locator TEXT,hash TEXT,payload JSONB) ON COMMIT DROP;
CREATE TEMP TABLE season_tech_stage(kind TEXT,field TEXT,locator TEXT,hash TEXT,payload JSONB) ON COMMIT DROP;
CREATE TEMP TABLE result_tech_stage(locator TEXT,hash TEXT,payload JSONB) ON COMMIT DROP;
{stage}
ANALYZE tech_stage;
ANALYZE season_tech_stage;
ANALYZE result_tech_stage;
ANALYZE data_sources, source_releases, external_identities, source_observations, historical_races, historical_drivers, historical_constructors, historical_race_results, historical_entrants;
SET LOCAL enable_nestloop = off;
INSERT INTO external_identities(source_id,entity_kind,external_id)
SELECT r.source_id,st.kind,st.external_id FROM tech_stage st CROSS JOIN tech_release r
ON CONFLICT(source_id,entity_kind,external_id) DO NOTHING;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM tech_stage st JOIN external_identities e ON e.entity_kind=st.kind AND e.external_id=st.external_id
 JOIN tech_release r ON e.source_id=r.source_id JOIN source_observations o ON o.external_identity_id=e.id AND o.release_id=r.id
 WHERE o.content_hash<>st.hash) THEN RAISE EXCEPTION 'Technical source observation drift'; END IF;
END $$;
INSERT INTO source_observations(release_id,external_identity_id,content_hash)
SELECT r.id,e.id,st.hash FROM tech_stage st CROSS JOIN tech_release r
JOIN external_identities e ON e.source_id=r.source_id AND e.entity_kind=st.kind AND e.external_id=st.external_id
ON CONFLICT(release_id,external_identity_id) DO NOTHING;
INSERT INTO historical_technical_entities(external_identity_id,release_id,entity_kind,display_name,source_locator,content_hash,source_payload)
SELECT e.id,r.id,st.kind,st.name,st.locator,st.hash,st.payload FROM tech_stage st CROSS JOIN tech_release r
JOIN external_identities e ON e.source_id=r.source_id AND e.entity_kind=st.kind AND e.external_id=st.external_id
ON CONFLICT(external_identity_id,release_id) DO NOTHING;
CREATE TEMP VIEW tech_resolve AS SELECT t.*,e.external_id FROM historical_technical_entities t
JOIN external_identities e ON e.id=t.external_identity_id JOIN tech_release r ON r.id=t.release_id;
CREATE TEMP VIEW core_resolve AS SELECT e.entity_kind,e.external_id,e.id FROM external_identities e JOIN tech_release r ON r.source_id=e.source_id;
UPDATE historical_technical_entities t SET manufacturer_id=m.id FROM tech_resolve m
WHERE t.release_id=m.release_id AND t.entity_kind='engine' AND m.entity_kind='engine_manufacturer'
 AND m.external_id=t.source_payload->>'engineManufacturerId';
UPDATE historical_technical_entities t SET constructor_id=c.id FROM historical_constructors c JOIN core_resolve e ON e.id=c.external_identity_id
WHERE t.entity_kind='chassis' AND t.release_id=(SELECT id FROM tech_release) AND e.external_id=t.source_payload->>'constructorId';
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM tech_resolve WHERE (entity_kind='engine' AND manufacturer_id IS NULL) OR (entity_kind='chassis' AND constructor_id IS NULL)) THEN RAISE EXCEPTION 'Unresolved technical manufacturer/constructor'; END IF;
 IF EXISTS (SELECT 1 FROM tech_stage st JOIN tech_resolve t ON t.entity_kind=st.kind AND t.external_id=st.external_id WHERE t.content_hash<>st.hash OR t.source_payload<>st.payload) THEN RAISE EXCEPTION 'Technical snapshot drift'; END IF;
END $$;
CREATE TEMP TABLE resolved_seasons ON COMMIT DROP AS
SELECT r.id AS release_id,(st.payload->>'year')::integer AS year,en.id AS entrant_id,c.id AS constructor_id,t.id AS technical_id,m.id AS manufacturer_id,st.locator,st.hash,st.payload
FROM season_tech_stage st CROSS JOIN tech_release r
LEFT JOIN core_resolve ei ON ei.entity_kind='entrant' AND ei.external_id=st.payload->>'entrantId'
LEFT JOIN historical_entrants en ON en.external_identity_id=ei.id
LEFT JOIN core_resolve ci ON ci.entity_kind='constructor' AND ci.external_id=st.payload->>'constructorId'
LEFT JOIN historical_constructors c ON c.external_identity_id=ci.id
LEFT JOIN tech_resolve t ON t.entity_kind=st.kind AND t.external_id=st.payload->>st.field
LEFT JOIN tech_resolve m ON m.entity_kind='engine_manufacturer' AND m.external_id=st.payload->>'engineManufacturerId';
INSERT INTO historical_season_technical_associations(release_id,season_year,entrant_id,constructor_id,technical_entity_id,engine_manufacturer_id,source_locator,content_hash,source_payload)
SELECT release_id,year,entrant_id,constructor_id,technical_id,manufacturer_id,locator,hash,payload FROM resolved_seasons
ON CONFLICT(release_id,source_locator) DO UPDATE SET content_hash=EXCLUDED.content_hash WHERE historical_season_technical_associations.content_hash=EXCLUDED.content_hash;
-- Hold parent result rows through resolution, snapshot insert and COMMIT.
-- The identity-invalidation trigger then orders any curated reassignment after
-- this snapshot or makes it visible before we resolve the source subject.
SELECT count(*) FROM (
 SELECT rr.id FROM result_tech_stage st
 JOIN core_resolve ri ON ri.entity_kind='race' AND ri.external_id=st.payload->>'raceId'
 JOIN historical_races ra ON ra.external_identity_id=ri.id
 JOIN historical_race_results rr ON rr.race_id=ra.id AND rr.position_display_order=(st.payload->>'positionDisplayOrder')::integer
 ORDER BY rr.id FOR UPDATE OF rr
) AS locked_technical_results;
CREATE TEMP TABLE resolved_results ON COMMIT DROP AS
SELECT rr.id AS result_id,r.id AS release_id,m.id AS manufacturer_id,t.id AS tyre_id,st.locator,st.hash,st.payload
FROM result_tech_stage st CROSS JOIN tech_release r
LEFT JOIN core_resolve ri ON ri.entity_kind='race' AND ri.external_id=st.payload->>'raceId'
LEFT JOIN historical_races ra ON ra.external_identity_id=ri.id
LEFT JOIN historical_race_results rr ON rr.race_id=ra.id AND rr.position_display_order=(st.payload->>'positionDisplayOrder')::integer
LEFT JOIN historical_drivers d ON d.id=rr.driver_id
LEFT JOIN core_resolve di ON di.id=d.external_identity_id
LEFT JOIN historical_constructors c ON c.id=rr.constructor_id
LEFT JOIN core_resolve ci ON ci.id=c.external_identity_id
LEFT JOIN tech_resolve m ON m.entity_kind='engine_manufacturer' AND m.external_id=st.payload->>'engineManufacturerId'
LEFT JOIN tech_resolve t ON t.entity_kind='tyre_manufacturer' AND t.external_id=st.payload->>'tyreManufacturerId'
WHERE di.external_id=st.payload->>'driverId' AND ci.external_id=st.payload->>'constructorId';
DO $$ BEGIN
 IF (SELECT count(*) FROM resolved_results)<>(SELECT count(*) FROM result_tech_stage) THEN RAISE EXCEPTION 'Missing or mismatched historical results'; END IF;
 IF EXISTS (SELECT 1 FROM historical_result_technical_associations a JOIN resolved_results st ON st.result_id=a.result_id AND st.release_id=a.release_id WHERE a.content_hash<>st.hash) THEN RAISE EXCEPTION 'Result technical snapshot drift'; END IF;
 IF EXISTS (SELECT 1 FROM historical_season_technical_associations a JOIN resolved_seasons st ON st.locator=a.source_locator AND st.release_id=a.release_id WHERE a.content_hash<>st.hash OR a.source_payload<>st.payload) THEN RAISE EXCEPTION 'Season technical snapshot drift'; END IF;
END $$;
SET LOCAL enable_nestloop = on;
INSERT INTO historical_result_technical_associations(result_id,release_id,engine_manufacturer_id,tyre_manufacturer_id,source_locator,content_hash)
SELECT result_id,release_id,manufacturer_id,tyre_id,locator,hash FROM resolved_results
ON CONFLICT(result_id,release_id) DO NOTHING;
-- Verify final persisted rows after conflict handling, including concurrent
-- non-cooperating writers; a matching hash alone cannot certify relational data.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM tech_stage st CROSS JOIN tech_release r
 JOIN external_identities e ON e.source_id=r.source_id AND e.entity_kind=st.kind AND e.external_id=st.external_id
 JOIN source_observations o ON o.external_identity_id=e.id AND o.release_id=r.id
 WHERE o.content_hash<>st.hash) THEN RAISE EXCEPTION 'Technical final observation drift'; END IF;
 IF EXISTS (SELECT 1 FROM resolved_seasons st JOIN historical_season_technical_associations a
 ON a.release_id=st.release_id AND a.source_locator=st.locator
 WHERE ROW(a.season_year,a.entrant_id,a.constructor_id,a.technical_entity_id,a.engine_manufacturer_id,a.content_hash,a.source_payload)
 IS DISTINCT FROM ROW(st.year,st.entrant_id,st.constructor_id,st.technical_id,st.manufacturer_id,st.hash,st.payload)) THEN
 RAISE EXCEPTION 'Season technical relational snapshot drift'; END IF;
 IF EXISTS (SELECT 1 FROM resolved_results st JOIN historical_result_technical_associations a
 ON a.release_id=st.release_id AND a.result_id=st.result_id
 WHERE ROW(a.engine_manufacturer_id,a.tyre_manufacturer_id,a.chassis_id,a.engine_id,a.source_locator,a.content_hash)
 IS DISTINCT FROM ROW(st.manufacturer_id,st.tyre_id,NULL::bigint,NULL::bigint,st.locator,st.hash)) THEN
 RAISE EXCEPTION 'Result technical relational snapshot drift'; END IF;
END $$;
COMMIT;
"""


def dataset(data, digest):
    usage = collections.defaultdict(set)
    for kind, field, _, _, raw in data['seasonal']:
        row = json.loads(raw)
        usage[(kind, row[field])].add(row['year'])
        if row.get('engineManufacturerId') is not None:
            usage[('engine_manufacturer', row['engineManufacturerId'])].add(row['year'])
    entities = []
    for kind, key, name, locator, sha, raw in data['entities']:
        years = sorted(usage[(kind, key)])
        entities.append({'kind': kind, 'id': key, 'name': name, 'observed_season_years': years,
                         'source_locator': locator, 'content_hash': sha, 'source_fields': json.loads(raw)})
    chassis = sorted((e for e in entities if e['kind']=='chassis'), key=lambda e:(-len(e['observed_season_years']),e['id']))[:100]
    return {'release': RELEASE, 'archive_sha256': digest, 'attribution': 'F1DB, CC BY 4.0',
            'semantics': 'Exact canonical source catalogue; season records do not establish race fitment, debut, wins, podiums or poles. Empty years mean no recorded seasonal entrant association, not no usage.',
            'entities': entities,
            'research_priority_100': {'method': 'Descending count of distinct recorded entrant seasons, canonical ID tie-break. Research coverage heuristic, not historical significance or race performance.', 'ids': [e['id'] for e in chassis]}}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--archive', required=True)
    p.add_argument('--checksums', required=True)
    p.add_argument('--dataset-output')
    p.add_argument('--dry-run', action='store_true')
    args = p.parse_args()
    data, digest = read_catalog(args.archive, args.checksums)
    if args.dataset_output:
        Path(args.dataset_output).write_text(json.dumps(dataset(data,digest),ensure_ascii=False,indent=2)+'\n')
    if not args.dry_run:
        subprocess.run(['psql',os.environ['DATABASE_URL'],'-X','-v','ON_ERROR_STOP=1'],input=build_sql(data,digest),text=True,check=True)
    print(json.dumps({'release':RELEASE,'entities':len(data['entities']),'seasonal_associations':len(data['seasonal']),'result_associations':len(data['results']),'database_written':not args.dry_run}))


if __name__ == '__main__':
    main()
