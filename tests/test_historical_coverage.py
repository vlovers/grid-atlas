import hashlib
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
SPEC = importlib.util.spec_from_file_location('historical_coverage', ROOT / 'scripts/audit_historical_coverage.py')
audit = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(audit)


class CoverageTests(unittest.TestCase):
    def test_null_zero_false_and_missing_are_distinct_for_every_record(self):
        matrix = io.StringIO()
        report = audit.build_report({'sample': [{'id': 'a', 'n': 0, 'f': False, 'v': None}, {'id': 'b', 'n': None, 'f': True}]}, 'a' * 64, matrix=matrix)
        fields = report['collections']['sample']['fields']
        self.assertEqual(fields['n']['states']['zero'], 1)
        self.assertEqual(fields['n']['states']['null'], 1)
        self.assertEqual(fields['f']['states']['false'], 1)
        self.assertEqual(fields['f']['states']['zero'], 0)
        self.assertEqual(fields['v']['states']['missing'], 1)
        self.assertEqual(fields['v']['coverage_ratio'], 0)
        self.assertEqual(fields['f']['coverage_ratio'], 1)
        self.assertEqual(json.loads(matrix.getvalue().splitlines()[1])['states']['v'], 'missing')

    def test_empty_values_never_count_as_populated(self):
        report = audit.build_report({'sample': [{'a': '', 'b': [], 'c': {}, 'd': ['known']}]}, 'a' * 64)
        fields = report['collections']['sample']['fields']
        self.assertEqual([fields[k]['populated'] for k in ('a', 'b', 'c', 'd')], [0, 0, 0, 1])

    def test_reference_and_date_errors_are_reproducible(self):
        collections = {'f1db-drivers': [{'id': 'one', 'dateOfBirth': '2000-01-01', 'dateOfDeath': '1999-12-31'}, {'id': 'one', 'dateOfBirth': '1900-02-29'}],
                       'f1db-races': [{'id': 1, 'year': 1950, 'date': '1951-01-01'}],
                       'f1db-seasons': [{'year': 1950}],
                       'results': [{'raceId': 2, 'driverId': 'missing', 'points': 0}]}
        quality = audit.check_quality(collections)
        checks = {f['check'] for f in quality['findings']}
        self.assertTrue({'orphan_reference', 'invalid_date', 'death_before_birth', 'race_season_date_mismatch', 'duplicate_natural_key'} <= checks)
        self.assertEqual(quality, audit.check_quality(collections))

    def test_shared_drivers_and_nonfinal_classifications_are_not_duplicates(self):
        report = audit.check_quality({'f1db-races-race-results': [
            {'raceId': 1, 'positionDisplayOrder': 1, 'driverId': 'a', 'positionNumber': 1, 'sharedCar': True},
            {'raceId': 1, 'positionDisplayOrder': 2, 'driverId': 'b', 'positionNumber': 1, 'sharedCar': True},
            {'raceId': 1, 'positionDisplayOrder': 3, 'driverId': 'c', 'positionNumber': None}]})
        self.assertEqual(report['findings'], [])
        self.assertTrue(any(r['status'] == 'not_checked_missing_target' for r in report['references']))

    def test_import_support_is_declared_separately_from_source_coverage(self):
        report = audit.build_report({'f1db-engines': [{'id': 'engine', 'capacity': 3.0}]}, 'a' * 64,
                                   expanded_fields={'f1db-engines': ['id']})
        self.assertEqual(report['summary']['supported_populated_cells_before'], 0)
        self.assertEqual(report['summary']['supported_populated_cells_after'], 1)
        self.assertEqual(report['collections']['f1db-engines']['fields']['id']['display_parity'], 'not_measured')

    def test_race_availability_groups_rows_without_inventing_session_applicability(self):
        report = audit.build_report({'f1db-races': [{'id': 1, 'year': 1950}, {'id': 2, 'year': 1950}],
                                     'f1db-races-sprint-results': [{'raceId': 1, 'driverId': 'a'}, {'raceId': 1, 'driverId': 'b'}]}, 'a' * 64)
        session = report['collections']['f1db-races-sprint-results']
        self.assertEqual(session['season_row_counts'], {'1950': 2})
        self.assertEqual(session['race_availability']['represented_races'], 1)
        self.assertEqual(session['race_availability']['race_ids_without_rows'], [2])

    def test_nested_elements_keep_null_and_zero_and_indexed_matrix(self):
        matrix = io.StringIO()
        report = audit.build_report({'sample': [{'id': 'one', 'rounds': [0, None, 2], 'obj': {'a': False}},
                                                 {'id': 'two', 'rounds': []}]}, 'a' * 64, matrix=matrix)
        nested = report['collections']['sample']['nested_fields']
        self.assertEqual(nested['/rounds/*']['observed_elements'], 3)
        self.assertEqual(nested['/rounds/*']['states']['zero'], 1)
        self.assertEqual(nested['/rounds/*']['states']['null'], 1)
        self.assertEqual(json.loads(matrix.getvalue().splitlines()[0])['nested_states']['/rounds/1'], ['null'])
        self.assertEqual(nested['/obj/a']['states']['false'], 1)

    def test_temporal_and_technical_contradictions_and_signed_timing(self):
        quality = audit.check_quality({
            'f1db-races': [{'id': 1, 'year': 1950, 'round': 2, 'circuitId': 'a', 'circuitLayoutId': 'wrong'}],
            'f1db-circuits-layouts': [{'id': 'wrong', 'circuitId': 'b'}],
            'f1db-chassis': [{'id': 'car', 'constructorId': 'one'}],
            'f1db-engines': [{'id': 'engine', 'engineManufacturerId': 'one'}],
            'f1db-seasons-entrants-chassis': [{'year': 1950, 'constructorId': 'two', 'chassisId': 'car'}],
            'f1db-seasons-entrants-engines': [{'year': 1950, 'engineManufacturerId': 'two', 'engineId': 'engine'}],
            'results': [{'raceId': 1, 'year': 1951, 'round': 3, 'laps': -1, 'gapMillis': -100}]})
        checks = {f['check'] for f in quality['findings'] if f['severity'] == 'error'}
        self.assertTrue({'layout_circuit_mismatch', 'chassis_constructor_mismatch', 'engine_manufacturer_mismatch',
                         'race_year_mismatch', 'race_round_mismatch', 'negative_laps'} <= checks)
        self.assertEqual([f['severity'] for f in quality['findings'] if f['check'] == 'signed_timing_delta'], ['info'])

    def test_raw_payload_retention_is_separate_from_typed_support(self):
        report = audit.build_report({'f1db-engines': [{'id': 'x', 'capacity': 3}]}, 'a' * 64,
                                   expanded_fields={'f1db-engines': ['id']},
                                   retained_fields={'f1db-engines': ['id', 'capacity']})
        self.assertEqual(report['summary']['supported_populated_cells_after'], 1)
        self.assertEqual(report['summary']['raw_retained_populated_cells_after'], 2)
        self.assertFalse(report['collections']['f1db-engines']['fields']['capacity']['import_support_after'])

    def test_circuit_coverage_keeps_event_lengths_and_noncontinuous_years(self):
        report = audit.build_report({'f1db-circuits': [{'id': 'a'}],
            'f1db-circuits-layouts': [{'id': 'a-1', 'circuitId': 'a', 'length': 5}],
            'f1db-races': [{'id': 1, 'year': 1950, 'circuitId': 'a', 'circuitLayoutId': 'a-1', 'courseLength': 4.9},
                           {'id': 2, 'year': 1952, 'circuitId': 'a', 'circuitLayoutId': 'a-1', 'courseLength': 5}]}, 'a' * 64)
        layout = report['circuits'][0]['configurations'][0]
        self.assertEqual(layout['observed_years'], [1950, 1952])
        self.assertEqual(layout['event_lengths_km'], [4.9, 5])
        self.assertEqual(report['circuits'][0]['categorized_official_records'], 'not_present_in_pinned_archive')

    def test_checksum_mismatch_fails_without_report(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            archive = root / 'f1db-json-splitted.zip'
            with zipfile.ZipFile(archive, 'w') as bundle:
                bundle.writestr('f1db-seasons.json', '[{"year":1950}]')
            checksums = root / 'checksums.txt'
            checksums.write_text('0' * 64 + '  f1db-json-splitted.zip\n')
            output = root / 'output.json'
            proc = subprocess.run([sys.executable, str(ROOT / 'scripts/audit_historical_coverage.py'), '--archive', str(archive), '--checksums', str(checksums), '--output', str(output)], capture_output=True, text=True)
            self.assertEqual(proc.returncode, 1)
            self.assertFalse(output.exists())

    def test_cli_outputs_auditable_matrix(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            archive = root / 'f1db-json-splitted.zip'
            with zipfile.ZipFile(archive, 'w') as bundle:
                bundle.writestr('f1db-seasons.json', '[{"year":1950}]')
                bundle.writestr('f1db-drivers.json', '[{"id":"one","dateOfDeath":null}]')
            digest = hashlib.sha256(archive.read_bytes()).hexdigest()
            checksums = root / 'checksums.txt'
            checksums.write_text(digest + '  f1db-json-splitted.zip\n')
            output, matrix = root / 'output.json', root / 'matrix.jsonl'
            proc = subprocess.run([sys.executable, str(ROOT / 'scripts/audit_historical_coverage.py'), '--archive', str(archive), '--checksums', str(checksums), '--output', str(output), '--entity-matrix', str(matrix)], capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            report = json.loads(output.read_text())
            self.assertEqual(report['source']['sha256'], digest)
            self.assertEqual(len(matrix.read_text().splitlines()), 2)


if __name__ == '__main__':
    unittest.main()
