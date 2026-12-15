import copy
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'packages/data-importer'))
spec = importlib.util.spec_from_file_location('technical_assertions', ROOT / 'packages/data-importer/import_technical_assertions.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class TechnicalAssertionsTests(unittest.TestCase):
    def setUp(self):
        self.document = json.loads((ROOT / 'data/technical-research/honda-pilot.json').read_text())

    def read(self, document):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'dataset.json'
            path.write_text(json.dumps(document))
            return module.read_assertions(path)

    def test_real_pilot_preserves_unknown_and_power_units(self):
        records = self.read(self.document)
        self.assertEqual(len(records), 39)
        self.assertEqual(sum(r['value'] is None for r in records), 6)
        self.assertEqual({r['unit'] for r in records if r['property'] == 'power'}, {'PS', 'hp (source label)'})
        self.assertIn('lower bound', next(r['conditions'] for r in records if r['external_id'] == 'honda-ra121e-35-v12' and r['property'] == 'power'))

    def test_modified_value_without_evidence_is_rejected(self):
        self.document['records'][0]['value'] = 9999
        with self.assertRaisesRegex(ValueError, 'Evidence'):
            self.read(self.document)

    def test_bad_temporal_range_rejected(self):
        self.document['records'][0]['valid_to_year'] = 1900
        with self.assertRaisesRegex(ValueError, 'applicability'):
            self.read(self.document)

    def test_evidence_cannot_move_to_different_subject_or_period(self):
        for key, value in [('external_id', 'another-car'), ('property', 'height'),
                           ('variant', 'another-variant'), ('valid_from_year', 1964)]:
            document = copy.deepcopy(self.document)
            document['records'][0][key] = value
            with self.assertRaisesRegex(ValueError, 'Evidence'):
                self.read(document)

    def test_missing_value_key_is_not_silent_unknown(self):
        del self.document['records'][0]['value']
        with self.assertRaisesRegex(ValueError, 'Explicit value'):
            self.read(self.document)

    def test_numeric_boolean_or_missing_unit_rejected(self):
        for value, unit in [(True, 'kg'), (float('inf'), 'kg'), (123, None), (-1, 'kg')]:
            document = copy.deepcopy(self.document)
            document['records'][0].update(value=value, unit=unit)
            with self.assertRaises(ValueError):
                self.read(document)

    def test_duplicate_assertions_rejected(self):
        self.document['records'].append(copy.deepcopy(self.document['records'][0]))
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            self.read(self.document)

    def test_fake_approval_rejected(self):
        self.document['status'] = 'approved'
        with self.assertRaisesRegex(ValueError, 'unapproved'):
            self.read(self.document)

    def test_sql_null_is_preserved(self):
        sql = module.build_sql(self.read(self.document), 'a' * 64)
        self.assertIn("NULLIF(payload->'value','null'::jsonb)", sql)
        self.assertIn('Technical assertion revision drift', sql)


if __name__ == '__main__':
    unittest.main()
