import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('research_queue', ROOT / 'scripts/build_technical_research_queue.py')
queue = importlib.util.module_from_spec(spec)
spec.loader.exec_module(queue)


class ResearchQueueTests(unittest.TestCase):
    def test_committed_queue_has_exact_distinct_canonical_subjects(self):
        report = json.loads((ROOT / 'data/technical-research/priority100.json').read_text())
        catalogue = json.loads((ROOT / 'data/technical-catalog/f1db-v2026.17.0.json').read_text())
        known = {e['id'] for e in catalogue['entities'] if e['kind'] == 'chassis'}
        ids = [r['id'] for r in report['cards']]
        self.assertEqual(len(ids), 100)
        self.assertEqual(len(set(ids)), 100)
        self.assertTrue(set(ids) <= known)
        self.assertTrue(set(queue.ANCHORS) <= set(ids))
        for card in report['cards']:
            self.assertTrue(all(v is None for v in card['unresolved'].values()))
            for period in card['seasonal_evidence']:
                parent = period['source_fields']
                self.assertEqual(parent['chassisId'], card['id'])
                for candidates in period['co_entrant_candidates'].values():
                    for candidate in candidates:
                        for key in ('year', 'entrantId', 'constructorId', 'engineManufacturerId'):
                            self.assertEqual(parent[key], candidate['source_fields'][key])

    def test_co_entrant_join_does_not_cross_manufacturer(self):
        collections = {'chassis': [{'id': 'car'}],
            'seasons-entrants-chassis': [{'year': 1960, 'entrantId': 'e', 'constructorId': 'c', 'engineManufacturerId': 'm', 'chassisId': 'car'}],
            'seasons-constructor-standings': [],
            'seasons-entrants-engines': [{'year': 1960, 'entrantId': 'e', 'constructorId': 'c', 'engineManufacturerId': 'other', 'engineId': 'bad'}],
            'seasons-entrants-drivers': [], 'seasons-entrants-tyre-manufacturers': []}
        report = queue.build_queue(collections, 'a' * 64)
        self.assertEqual(report['cards'][0]['seasonal_evidence'][0]['co_entrant_candidates']['engines'], [])


if __name__ == '__main__':
    unittest.main()
