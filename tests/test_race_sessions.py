import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'packages/data-importer'))
from import_race_sessions import COLLECTIONS, build_sql, read_sessions
from import_seasons import ASSET


class RaceSessionTests(unittest.TestCase):
    def fixture(self, rows=None, collection='qualifying-results', *, change=None):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        archive = Path(tmp.name) / ASSET
        records = {
            'f1db-seasons.json': [{'year': 1950}],
            'f1db-races.json': [{'id': 1, 'year': 1950, 'round': 1}],
            'f1db-drivers.json': [{'id': 'farina'}],
            'f1db-constructors.json': [{'id': 'alfa-romeo'}],
            **{f'f1db-races-{key}.json': [] for key in COLLECTIONS},
        }
        records[f'f1db-races-{collection}.json'] = [self.row()] if rows is None else rows
        if change:
            change(records)
        with zipfile.ZipFile(archive, 'w') as bundle:
            for key, value in records.items():
                bundle.writestr(key, json.dumps(value))
        checksum = Path(tmp.name) / 'checksums_sha256.txt'
        checksum.write_text(hashlib.sha256(archive.read_bytes()).hexdigest() + '  ' + ASSET + '\n')
        return archive, checksum

    def row(self, **changes):
        value = {'raceId': 1, 'year': 1950, 'round': 1, 'positionDisplayOrder': 1,
                 'driverId': 'farina', 'constructorId': 'alfa-romeo',
                 'timeMillis': None, 'laps': 0, 'fastestLap': False}
        value.update(changes)
        return value

    def test_exact_payload_preserves_null_zero_false_and_missing(self):
        row = self.row()
        rows, subjects, digest = read_sessions(*self.fixture([row]))
        self.assertEqual(len(subjects), 3)
        self.assertEqual(len(rows), 1)
        payload = json.loads(rows[0][-1])
        self.assertIsNone(payload['timeMillis'])
        self.assertEqual(payload['laps'], 0)
        self.assertIs(payload['fastestLap'], False)
        self.assertNotIn('q1Millis', payload)
        self.assertEqual(rows[0][-2], hashlib.sha256(rows[0][-1].encode()).hexdigest())
        self.assertEqual(rows[0][-3], 'f1db-races-qualifying-results.json#raceId=1&positionDisplayOrder=1')
        sql = build_sql(rows, subjects, digest)
        self.assertIn('ON CONFLICT (release_id,race_id,collection,position_display_order) DO NOTHING', sql)
        self.assertIn('Existing session snapshot differs; import rolled back', sql)
        self.assertIn('Missing or mismatched canonical source observation', sql)
        self.assertNotIn('DO UPDATE', sql)

    def test_shared_or_multiple_driver_records_have_distinct_display_slots(self):
        rows, _, _ = read_sessions(*self.fixture([self.row(), self.row(positionDisplayOrder=2)]))
        self.assertEqual(len(rows), 2)

    def test_duplicate_session_slot_rejected(self):
        with self.assertRaisesRegex(ValueError, 'Duplicate session slot'):
            read_sessions(*self.fixture([self.row(), self.row()]))

    def test_unknown_driver_constructor_and_race_rejected(self):
        for key, value in [('driverId', 'absent'), ('constructorId', 'absent'), ('raceId', 2)]:
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, 'Unknown'):
                read_sessions(*self.fixture([self.row(**{key: value})]))

    def test_year_round_mismatch_or_boolean_rejected(self):
        for key, value in [('year', 1951), ('round', 2), ('round', True), ('raceId', True), ('positionDisplayOrder', True)]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                read_sessions(*self.fixture([self.row(**{key: value})]))

    def test_driver_and_constructor_standings_allow_only_correct_subject(self):
        for collection, absent in [('driver-standings', 'constructorId'), ('constructor-standings', 'driverId')]:
            row = self.row()
            del row[absent]
            rows, _, _ = read_sessions(*self.fixture([row], collection))
            self.assertEqual(len(rows), 1)
            with self.assertRaisesRegex(ValueError, 'Invalid subject'):
                read_sessions(*self.fixture([self.row()], collection))

    def test_missing_collection_rejected_instead_of_silent_zero_coverage(self):
        def change(records):
            del records['f1db-races-pit-stops.json']
        with self.assertRaisesRegex(ValueError, 'Expected exactly one'):
            read_sessions(*self.fixture(change=change))

    def test_nonfinite_source_value_rejected(self):
        with self.assertRaises(ValueError):
            read_sessions(*self.fixture([self.row(timeMillis=float('nan'))]))

    def test_tampered_archive_rejected(self):
        archive, checksums = self.fixture()
        checksums.write_text('0' * 64 + '  ' + ASSET)
        with self.assertRaisesRegex(ValueError, 'mismatch'):
            read_sessions(archive, checksums)

    def test_digest_sql_injection_rejected(self):
        with self.assertRaisesRegex(ValueError, 'digest'):
            build_sql([], [], "'; DROP TABLE historical_races;--")


if __name__ == '__main__':
    unittest.main()
