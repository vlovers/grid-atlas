#!/usr/bin/env python3
"""Opt-in real PostgreSQL checks; run only against an imported disposable DB."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'packages/data-importer'))
from import_race_sessions import build_sql, canonical, read_sessions


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', required=True)
    parser.add_argument('--checksums', required=True)
    args = parser.parse_args()
    if os.environ.get('GRID_ATLAS_TEST_DISPOSABLE_DATABASE') != '1':
        parser.error('Set GRID_ATLAS_TEST_DISPOSABLE_DATABASE=1 for an imported disposable DB')
    url = os.environ['DATABASE_URL']
    command = ['psql', url, '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1']

    def sql(query, *, fail=None):
        result = subprocess.run(command, input=query, text=True, capture_output=True)
        if fail:
            assert result.returncode != 0 and fail in result.stderr, result.stderr
        else:
            assert result.returncode == 0, result.stderr
        return result.stdout.strip()

    rows, subjects, digest = read_sessions(args.archive, args.checksums)
    expected = {(row[3], row[0], row[4]): row for row in rows}
    actual = sql("""SELECT json_build_object('collection',x.collection,'race',e.external_id,
      'order',x.position_display_order,'hash',x.content_hash,'payload',x.source_payload,
      'driver',ed.external_id,'constructor',ec.external_id)
     FROM historical_race_session_records x
     JOIN source_releases sr ON sr.id=x.release_id
     JOIN data_sources ds ON ds.id=sr.source_id AND ds.slug='f1db'
     JOIN historical_races r ON r.id=x.race_id JOIN external_identities e ON e.id=r.external_identity_id
     LEFT JOIN historical_drivers d ON d.id=x.driver_id
     LEFT JOIN external_identities ed ON ed.id=d.external_identity_id
     LEFT JOIN historical_constructors c ON c.id=x.constructor_id
     LEFT JOIN external_identities ec ON ec.id=c.external_identity_id
     WHERE sr.release_tag='v2026.17.0' AND sr.artifact_name='f1db-json-splitted.zip';""")
    seen = set()
    for line in actual.splitlines():
        value = json.loads(line)
        key = (value['collection'], value['race'], value['order'])
        assert key not in seen, key
        seen.add(key)
        source = expected[key]
        assert value['payload'] == json.loads(source[-1]), key
        assert value['hash'] == hashlib.sha256(canonical(value['payload']).encode()).hexdigest() == source[-2], key
        assert (value['driver'], value['constructor']) == (source[5], source[6]), key
    assert seen == set(expected), (len(seen), len(expected))
    # A small real source slice exercises repeat/conflict behavior quickly; full
    # archive import and parity above prove the complete storage population.
    row = next(row for row in rows if row[3] == 'race-results')
    subset = build_sql([row], subjects, digest)
    sql(subset)
    target = sql(f"""SELECT x.id||','||x.canonical_result_id||','||x.driver_id||','||
      (SELECT min(id) FROM historical_drivers WHERE id<>x.driver_id)
      FROM historical_race_session_records x JOIN historical_races r ON r.id=x.race_id
      JOIN external_identities e ON e.id=r.external_identity_id
      WHERE x.collection='race-results' AND e.external_id='{row[0]}'
      AND x.position_display_order={row[4]};""")
    record_id, result_id, driver_id, other_driver = map(int, target.split(','))
    sql(f"UPDATE historical_race_session_records SET content_hash=repeat('0',64) WHERE id={record_id};",
        fail='Race session source snapshots are immutable')
    # Delete and replace one snapshot inside the same test transaction, then run
    # the actual importer SQL. Its mismatch error rolls back the replacement.
    conflict_setup = f"""BEGIN;
      SELECT pg_advisory_xact_lock(17021951);
      CREATE TEMP TABLE old_session ON COMMIT DROP AS SELECT * FROM historical_race_session_records WHERE id={record_id};
      DELETE FROM historical_race_session_records WHERE id={record_id};
      INSERT INTO historical_race_session_records(release_id,race_id,collection,position_display_order,
       driver_id,constructor_id,canonical_result_id,source_locator,content_hash,source_payload)
      SELECT release_id,race_id,collection,position_display_order,driver_id,constructor_id,
       canonical_result_id,source_locator,repeat('0',64),source_payload FROM old_session;
    """
    sql(conflict_setup + subset.replace('\nBEGIN;', '\n', 1),
        fail='Existing session snapshot differs; import rolled back')
    assert sql(f'SELECT count(*) FROM historical_race_session_records WHERE id={record_id};') == '1'
    # Hold the actual importer's canonical locks between resolution and insert.
    # A second PostgreSQL connection must fail its curated identity edit on lock
    # timeout; after the importer commits that same edit must invalidate detail.
    marker = 'CREATE TEMP TABLE resolved_sessions ON COMMIT DROP AS'
    assert marker in subset
    concurrent = subset.replace(marker, 'SELECT pg_sleep(4) /* race_session_lock_probe */;\n' + marker, 1)
    with tempfile.TemporaryFile(mode='w+') as receipt:
        process = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=receipt, stderr=receipt, text=True)
        process.stdin.write(concurrent)
        process.stdin.close()
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            sleeping = sql("SELECT count(*) FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND wait_event='PgSleep' AND query LIKE '%race_session_lock_probe%';")
            if sleeping == '1':
                break
            if process.poll() is not None:
                raise AssertionError('Importer ended before concurrency probe')
            time.sleep(0.1)
        else:
            process.terminate()
            raise AssertionError('Timed out waiting for actual importer lock probe')
        sql(f"BEGIN; SET LOCAL lock_timeout='400ms'; UPDATE historical_race_results SET driver_id={other_driver} WHERE id={result_id}; COMMIT;",
            fail='canceling statement due to lock timeout')
        assert process.wait(timeout=20) == 0
    assert sql(f'SELECT driver_id FROM historical_race_results WHERE id={result_id};') == str(driver_id)
    # Roll back after observing the real trigger's cleanup, preserving the full
    # archive for other acceptance checks in the same disposable environment.
    sql(f"""BEGIN;
      SELECT pg_advisory_xact_lock(17021951);
      UPDATE historical_race_results SET driver_id={other_driver} WHERE id={result_id};
      DO $test$ BEGIN
       IF EXISTS (SELECT 1 FROM historical_race_session_records WHERE canonical_result_id={result_id})
        THEN RAISE EXCEPTION 'Stale canonical result detail survived identity edit'; END IF;
      END $test$;
      ROLLBACK;""")
    assert sql(f'SELECT count(*) FROM historical_race_session_records WHERE id={record_id};') == '1'
    print(json.dumps({'status': 'PASS', 'source_rows_compared': len(rows), 'source_sha256': digest,
       'checks': ['all payloads and source hashes', 'all driver/constructor references',
                  'repeat import', 'snapshot immutability', 'conflict rollback',
                  'two-connection canonical identity serialization', 'identity invalidation rollback']}, sort_keys=True))


if __name__ == '__main__':
    main()
