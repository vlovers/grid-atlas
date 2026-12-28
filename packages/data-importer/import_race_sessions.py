#!/usr/bin/env python3
"""Retain pinned race-session detail with exact source and temporal identity.

No session, scoring applicability or lap-by-lap values are inferred. Collection
names follow F1DB, including historical qualifying formats. Existing result
statistics remain authoritative for the old read model; these are source records.
"""
import argparse
from collections import Counter
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import zipfile

from import_seasons import ASSET, RELEASE, verified_seasons

COLLECTIONS = (
    'constructor-standings', 'driver-of-the-day-results', 'driver-standings',
    'fastest-laps', 'free-practice-1-results', 'free-practice-2-results',
    'free-practice-3-results', 'free-practice-4-results', 'pit-stops',
    'pre-qualifying-results', 'qualifying-1-results', 'qualifying-2-results',
    'qualifying-results', 'race-results', 'sprint-qualifying-results',
    'sprint-race-results', 'sprint-starting-grid-positions',
    'starting-grid-positions', 'warming-up-results',
)


def canonical(row):
    return json.dumps(row, sort_keys=True, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def fingerprint(row):
    return hashlib.sha256(canonical(row).encode()).hexdigest()


def read_sessions(archive, checksums):
    _, digest = verified_seasons(archive, checksums)
    with zipfile.ZipFile(archive) as bundle:
        def read(name):
            matches = [n for n in bundle.namelist() if Path(n).name == name]
            if len(matches) != 1:
                raise ValueError(f'Expected exactly one {name}')
            rows = json.loads(bundle.read(matches[0]))
            if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
                raise ValueError(f'Invalid record array: {name}')
            return rows

        subjects = []
        indexes = {}
        for kind, filename in (('race', 'f1db-races.json'), ('driver', 'f1db-drivers.json'),
                               ('constructor', 'f1db-constructors.json')):
            records = read(filename)
            index = {}
            for row in records:
                key = row.get('id')
                if (kind == 'race' and (type(key) is not int or key < 1)) or (
                    kind != 'race' and (not isinstance(key, str) or not key.strip())):
                    raise ValueError(f'Invalid {kind} identity')
                if key in index:
                    raise ValueError(f'Duplicate {kind} identity')
                index[key] = row
                subjects.append((kind, str(key), fingerprint(row)))
            indexes[kind] = index
        output = []
        for collection in COLLECTIONS:
            filename = f'f1db-races-{collection}.json'
            seen = set()
            for row in read(filename):
                race, order = row.get('raceId'), row.get('positionDisplayOrder')
                if type(race) is not int or race not in indexes['race']:
                    raise ValueError(f'Unknown race in {filename}')
                if type(order) is not int or order < 1:
                    raise ValueError(f'Invalid display order in {filename}')
                if (race, order) in seen:
                    raise ValueError(f'Duplicate session slot in {filename}')
                seen.add((race, order))
                race_record = indexes['race'][race]
                if any(type(row.get(key)) is not int or row[key] != race_record.get(key)
                       for key in ('year', 'round')):
                    raise ValueError(f'Session race year/round mismatch in {filename}')
                for field, kind in (('driverId', 'driver'), ('constructorId', 'constructor')):
                    value = row.get(field)
                    if value is not None and (not isinstance(value, str) or value not in indexes[kind]):
                        raise ValueError(f'Unknown {kind} in {filename}')
                if collection == 'constructor-standings':
                    valid_subject = row.get('constructorId') is not None and row.get('driverId') is None
                elif collection == 'driver-standings':
                    valid_subject = row.get('driverId') is not None and row.get('constructorId') is None
                else:
                    valid_subject = row.get('driverId') is not None and row.get('constructorId') is not None
                if not valid_subject:
                    raise ValueError(f'Invalid subject in {filename}')
                payload = canonical(row)
                output.append((str(race), row['year'], row['round'], collection, order,
                               row.get('driverId'), row.get('constructorId'),
                               f'{filename}#raceId={race}&positionDisplayOrder={order}',
                               hashlib.sha256(payload.encode()).hexdigest(), payload))
    return output, subjects, digest


def build_sql(rows, subjects, digest):
    if len(digest) != 64 or any(c not in '0123456789abcdef' for c in digest):
        raise ValueError('Invalid release digest')
    def csv_text(values):
        out = io.StringIO(newline='')
        csv.writer(out, lineterminator='\n').writerows(values)
        return out.getvalue()
    return f"""\\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(17021951);
CREATE TEMP TABLE session_subjects(kind TEXT,external_id TEXT,content_hash TEXT) ON COMMIT DROP;
COPY session_subjects FROM STDIN WITH (FORMAT csv);
{csv_text(subjects)}\\.
CREATE TEMP TABLE session_stage(race_external_id TEXT,year INTEGER,round INTEGER,
 collection TEXT,display_order INTEGER,driver_external_id TEXT,constructor_external_id TEXT,
 locator TEXT,content_hash TEXT,payload JSONB) ON COMMIT DROP;
COPY session_stage FROM STDIN WITH (FORMAT csv);
{csv_text(rows)}\\.
ANALYZE session_subjects;
ANALYZE session_stage;
ANALYZE data_sources, source_releases, external_identities, source_observations, historical_races, historical_drivers, historical_constructors, historical_race_results;
-- Right after an import the planner expects one row and would loop over 220,000 of them; hash joins take under a second.
SET LOCAL enable_nestloop = off;
DO $guard$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM source_releases r JOIN data_sources s ON s.id=r.source_id
  WHERE s.slug='f1db' AND r.release_tag='{RELEASE}' AND r.artifact_name='{ASSET}' AND r.sha256='{digest}')
 THEN RAISE EXCEPTION 'Matching pinned release absent'; END IF;
 IF EXISTS (SELECT 1 FROM session_subjects st WHERE NOT EXISTS (
  SELECT 1 FROM data_sources s
  JOIN external_identities e ON e.source_id=s.id AND e.entity_kind=st.kind AND e.external_id=st.external_id
  JOIN source_releases r ON r.source_id=s.id AND r.release_tag='{RELEASE}' AND r.artifact_name='{ASSET}' AND r.sha256='{digest}'
  JOIN source_observations o ON o.release_id=r.id AND o.external_identity_id=e.id AND o.content_hash=st.content_hash
  WHERE s.slug='f1db'))
 THEN RAISE EXCEPTION 'Missing or mismatched canonical source observation'; END IF;
END $guard$;
-- Canonical identity edits must serialize with detail attachment. In particular,
-- a result edit after resolution cannot evade its AFTER UPDATE invalidation
-- trigger by occurring before the new detail exists. Use stable lock order.
SELECT count(*) FROM (SELECT r.id FROM historical_races r
 JOIN external_identities e ON e.id=r.external_identity_id
 JOIN data_sources s ON s.id=e.source_id AND s.slug='f1db'
 WHERE e.entity_kind='race' AND EXISTS
  (SELECT 1 FROM session_stage st WHERE st.race_external_id=e.external_id)
 ORDER BY r.id FOR SHARE OF r) AS locked_session_races;
SELECT count(*) FROM (SELECT rr.id FROM historical_race_results rr
 JOIN historical_races r ON r.id=rr.race_id
 JOIN external_identities e ON e.id=r.external_identity_id
 JOIN data_sources s ON s.id=e.source_id AND s.slug='f1db'
 JOIN session_stage st ON st.collection='race-results'
  AND st.race_external_id=e.external_id AND st.display_order=rr.position_display_order
 WHERE e.entity_kind='race'
 ORDER BY rr.id FOR UPDATE OF rr) AS locked_session_results;
CREATE TEMP TABLE resolved_sessions ON COMMIT DROP AS
 SELECT sr.id release_id,r.id race_id,st.collection,st.display_order,
  d.id driver_id,c.id constructor_id,rr.id canonical_result_id,st.locator,st.content_hash,st.payload,
  st.year,st.round,r.season_year actual_year,r.round actual_round
 FROM session_stage st
 JOIN data_sources s ON s.slug='f1db'
 JOIN source_releases sr ON sr.source_id=s.id AND sr.release_tag='{RELEASE}' AND sr.artifact_name='{ASSET}' AND sr.sha256='{digest}'
 JOIN external_identities er ON er.source_id=s.id AND er.entity_kind='race' AND er.external_id=st.race_external_id
 JOIN historical_races r ON r.external_identity_id=er.id
 LEFT JOIN external_identities ed ON ed.source_id=s.id AND ed.entity_kind='driver' AND ed.external_id=st.driver_external_id
 LEFT JOIN historical_drivers d ON d.external_identity_id=ed.id
 LEFT JOIN external_identities ec ON ec.source_id=s.id AND ec.entity_kind='constructor' AND ec.external_id=st.constructor_external_id
 LEFT JOIN historical_constructors c ON c.external_identity_id=ec.id
 LEFT JOIN historical_race_results rr ON st.collection='race-results' AND rr.race_id=r.id
  AND rr.position_display_order=st.display_order AND rr.driver_id=d.id AND rr.constructor_id=c.id;
SET LOCAL enable_nestloop = on;
DO $resolved$ BEGIN
 IF (SELECT count(*) FROM resolved_sessions) <> (SELECT count(*) FROM session_stage)
  OR EXISTS (SELECT 1 FROM resolved_sessions WHERE year<>actual_year OR round<>actual_round
    OR (collection='race-results' AND canonical_result_id IS NULL)
    OR (collection<>'constructor-standings' AND driver_id IS NULL)
    OR (collection<>'driver-standings' AND constructor_id IS NULL))
 THEN RAISE EXCEPTION 'Missing or changed canonical session subjects/results'; END IF;
END $resolved$;
INSERT INTO historical_race_session_records(release_id,race_id,collection,position_display_order,
 driver_id,constructor_id,canonical_result_id,source_locator,content_hash,source_payload)
SELECT release_id,race_id,collection,display_order,driver_id,constructor_id,canonical_result_id,
 locator,content_hash,payload FROM resolved_sessions
ON CONFLICT (release_id,race_id,collection,position_display_order) DO NOTHING;
-- Includes a conflict inserted by another writer after preflight. Never silently
-- overwrite an existing snapshot or attach another driver's result detail.
DO $after_write$ BEGIN
 IF EXISTS (SELECT 1 FROM resolved_sessions st
  JOIN historical_race_session_records x ON x.release_id=st.release_id AND x.race_id=st.race_id
    AND x.collection=st.collection AND x.position_display_order=st.display_order
  WHERE (x.driver_id,x.constructor_id,x.canonical_result_id,x.source_locator,x.content_hash,x.source_payload)
   IS DISTINCT FROM (st.driver_id,st.constructor_id,st.canonical_result_id,st.locator,st.content_hash,st.payload))
 THEN RAISE EXCEPTION 'Existing session snapshot differs; import rolled back'; END IF;
END $after_write$;
COMMIT;
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', required=True)
    parser.add_argument('--checksums', required=True)
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args()
    rows, subjects, digest = read_sessions(args.archive, args.checksums)
    counts = Counter(row[3] for row in rows)
    if not args.dry_run:
        url = os.environ.get('DATABASE_URL')
        if not url:
            parser.error('DATABASE_URL required unless --dry-run')
        subprocess.run(['psql', url, '-X', '-v', 'ON_ERROR_STOP=1'],
                       input=build_sql(rows, subjects, digest), text=True, check=True)
    print(json.dumps({'release': RELEASE, 'sha256': digest, 'records': len(rows),
                      'collections': dict(sorted(counts.items())), 'dry_run': args.dry_run}, sort_keys=True))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError, zipfile.BadZipFile) as exc:
        print(f'Race-session import failed: {exc}', file=sys.stderr)
        sys.exit(1)
