"""Regression checks on real pinned constructor research output, not approvals."""
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class ConstructorEncyclopediaTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.collection = json.loads((ROOT / 'docs/editorial/constructors/encyclopedia-187/profiles.json').read_text())
        cls.profiles = {p['constructor_id']: p for p in cls.collection['profiles']}

    def test_full_identity_and_locale_coverage(self):
        self.assertEqual(len(self.profiles), 187)
        self.assertEqual(len(self.collection['profiles']), 187)
        for p in self.profiles.values():
            self.assertEqual(set(p['locales']), {'en', 'uk'})
            self.assertEqual(len(p['locales']['en']), len(p['locales']['uk']))
            self.assertEqual(p['publication'], 'unpublished')
            self.assertEqual(p['independent_review'], 'pending')

    def test_first_is_not_invented_race_participation(self):
        p = self.profiles['first']
        self.assertEqual(p['activity_seasons'], [1989])
        self.assertEqual(p['identity']['totalRaceEntries'], 0)
        self.assertEqual(p['result_observations']['rows'], 0)
        self.assertEqual(p['driver_relationships'], [])
        self.assertIn('zero race entries', p['locales']['en'][0])
        self.assertIn('No race-result rows', p['locales']['en'][1])

    def test_vanwall_shared_win_retains_both_drivers(self):
        text = ' '.join(self.profiles['vanwall']['locales']['en'])
        victory = next(s for s in self.profiles['vanwall']['locales']['en'] if 'earliest recorded victory' in s)
        self.assertIn('1957', victory)
        self.assertIn('Stirling Moss', victory)
        self.assertIn('Tony Brooks', victory)
        self.assertIn('Shared-car', text)

    def test_namesakes_are_distinct(self):
        for cid in ('ats', 'ats-wheels', 'lotus', 'lotus-f1', 'lotus-racing'):
            self.assertEqual(self.profiles[cid]['identity']['id'], cid)
        self.assertNotEqual(self.profiles['ats']['activity_seasons'], self.profiles['ats-wheels']['activity_seasons'])

    def test_source_totals_and_relationships(self):
        for p in self.profiles.values():
            for key in ('totalRaceEntries', 'totalRaceStarts', 'totalRaceWins', 'totalPodiums', 'totalPolePositions', 'totalFastestLaps'):
                self.assertEqual(p['identity'][key], sum(s[key] for s in p['season_records']), (p['constructor_id'], key))
            for r in p['driver_relationships']:
                self.assertTrue(set(r['seasons']) <= set(p['activity_seasons']))
            for e in p['evidence']:
                self.assertIn(p['constructor_id'], e['selector'].values())

    def test_existing_narrative_is_preserved_as_research(self):
        for cid in ('ferrari', 'mclaren', 'williams', 'lotus', 'brabham', 'tyrrell', 'benetton', 'renault', 'mercedes', 'red-bull', 'minardi', 'jordan', 'brawn'):
            manuscripts = self.profiles[cid]['existing_manuscripts']
            self.assertTrue(manuscripts, cid)
            for m in manuscripts:
                self.assertTrue((ROOT / m['path']).is_file())
                self.assertEqual(m['review'], 'pending')


if __name__ == '__main__':
    unittest.main()
