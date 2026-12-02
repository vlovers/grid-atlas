import importlib.util
import json
import re
from pathlib import Path
import unittest
from datetime import date, datetime, timezone
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'docs/editorial/constructors/encyclopedia-187'
spec = importlib.util.spec_from_file_location('constructor_review', ROOT / 'scripts/prepare-constructor-content.py')
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)


class ConstructorHistoryTest(unittest.TestCase):
    def test_research_calendar_is_host_independent_and_still_rejects_future_dates(self):
        self.assertEqual(review.archive_day(datetime(2026,12,2,22,tzinfo=timezone.utc)),date(2026,12,3))
        self.assertEqual(review.archive_day(datetime(2026,12,2,21,tzinfo=timezone.utc)),date(2026,12,2))
        dossier=review.all_dossiers()[0]
        with patch.object(review,'archive_day',return_value=date(2020,1,1)):
            with self.assertRaisesRegex(ValueError,'Future source access'):
                review.validate([dossier])

    def setUp(self):
        self.dossiers = json.loads((BASE/'historical.json').read_text())['dossiers']
        self.checkpoint = json.loads((BASE/'checkpoint.json').read_text())

    def test_real_manuscripts_and_checkpoint(self):
        ids=review.validate(self.dossiers)
        self.assertEqual(ids,set(self.checkpoint['completed']))
        groups=[set(self.checkpoint[k]) for k in ('preserved','completed','remaining')]
        self.assertEqual(len(set.union(*groups)),187)
        self.assertEqual(sum(map(len,groups)),187)
        for d in self.dossiers:
            for s in d['sections']:
                self.assertTrue(any('\u0400'<=c<='\u04ff' for c in s['uk']))
                # Paired paragraphs share exact provenance, rather than independent fact selections.
                self.assertTrue(s['source_indices'])
            self.assertIsNone(d['verification']['pipeline_decision'])

    def test_all_187_are_reviewable_without_rewriting_preserved_manuscripts(self):
        dossiers=review.all_dossiers()
        self.assertEqual(len(review.validate(dossiers)),187)
        for d in dossiers:
            if d.get('origins'):
                self.assertEqual(d['supplementary_source_check']['performed_by'],'Codex')
                self.assertIsNone(d['supplementary_source_check']['publication_decision'])
        preserved=review.preserved_dossiers()
        self.assertEqual({d['constructor_id'] for d in preserved},set(self.checkpoint['preserved']))
        for d in preserved:
            self.assertTrue(d['origins'])
            self.assertTrue(all(s['accessed_on'] is None for s in d['sources']))
            for section in d['sections']:
                self.assertNotIn('Source inspection queue',section['uk'])
                self.assertNotIn('Research locators',section['uk'])

    def test_new_locale_numeric_facts_match(self):
        def numbers(text):
            # F1 is a name in English but often rendered словами in Ukrainian.
            return set(re.findall(r'\d+',re.sub(r'F1|Formula 1|Формул[а-яіїєґ]+-1','',text)))
        for d in self.dossiers:
            for section in d['sections']:
                self.assertEqual(numbers(section['en']),numbers(section['uk']),d['constructor_id'])

    def test_resolved_constructor_attributions_do_not_regress(self):
        by_id={d['constructor_id']:d for d in self.dossiers}
        krakau=by_id['krakau']['sections'][0]
        self.assertIn('Harry Merkel',krakau['en'])
        self.assertIn('Гаррі Меркеля',krakau['uk'])
        epperly=by_id['epperly']
        self.assertTrue(any(s['publisher']=='Indianapolis Motor Speedway Museum' for s in epperly['sources']))
        self.assertNotIn('championship-winning', ' '.join(s['en'] for s in epperly['sections']))
        self.assertEqual(epperly['sections'][1]['presentation'],'conflict_disclosed')

    def test_shared_pipeline_projection_preserves_prose_and_fabricates_no_verification(self):
        dossiers=review.all_dossiers();bundle=review.pipeline_input(dossiers)
        self.assertEqual(len(bundle['items']),187)
        for d,item in zip(dossiers,bundle['items']):
            self.assertEqual(item['entity'],dict(type='constructor',id=d['constructor_id']))
            self.assertIsNone(item['authorship']['fact_checker'])
            self.assertIsNone(item['editorial_review'])
            for section,block,claim in zip(d['sections'],item['blocks'],item['claims']):
                self.assertEqual(block['body'],{locale:section[locale] for locale in ('en','uk')})
                self.assertEqual(block['body'],claim['statement'])
                self.assertEqual(claim['verification']['status'],'unverified')
                self.assertEqual(claim['evidence'],[])
        self.assertEqual(len(bundle['evidence_requests']),sum(len(d['sections']) for d in dossiers))


if __name__=='__main__':unittest.main()
