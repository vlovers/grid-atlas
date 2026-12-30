"""Technical source semantics, integrity and SQL contract tests (synthetic input)."""
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import zipfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'packages/data-importer'))
spec = importlib.util.spec_from_file_location('technical_catalog',ROOT/'packages/data-importer/import_technical_catalog.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class TechnicalCatalogTests(unittest.TestCase):
    def data(self):
        row={'id':'test','name':'Test','constructorId':'constructor'}
        return {'entities':[('chassis','test','Test','f1db-chassis.json#id=test',m.content_hash(row),m.canonical(row))],
                'seasonal':[('chassis','chassisId','f1db-seasons-entrants-chassis.json#/0','a'*64,m.canonical({'year':1950,'chassisId':'test'}))], 'results':[]}

    def archive(self, mutate=None):
        base={
          'f1db-seasons.json':[{'year':1950}],
          'f1db-chassis.json':[{'id':'chassis','name':'Test','constructorId':'constructor'}],
          'f1db-engines.json':[{'id':'engine','name':'Motor','engineManufacturerId':'maker','capacity':None}],
          'f1db-engine-manufacturers.json':[{'id':'maker','name':'Maker'}],
          'f1db-tyre-manufacturers.json':[{'id':'tyre','name':'Tyre'}],
          'f1db-races-race-results.json':[{'raceId':1,'positionDisplayOrder':1,'engineManufacturerId':'maker','tyreManufacturerId':None}],
        }
        for kind,field in m.LINKS.items():
            name='f1db-seasons-entrants-'+kind.replace('_','-')+('.json' if kind=='chassis' else 's.json')
            base[name]=[{'year':1950,'entrantId':'entrant','constructorId':'constructor','engineManufacturerId':'maker',field:{'chassis':'chassis','engine':'engine','tyre_manufacturer':'tyre'}[kind]}]
        if mutate: mutate(base)
        temp=tempfile.TemporaryDirectory();self.addCleanup(temp.cleanup)
        archive=Path(temp.name)/m.ASSET
        with zipfile.ZipFile(archive,'w') as z:
            for name,rows in base.items():z.writestr(name,json.dumps(rows))
        checksums=Path(temp.name)/'checksums.txt'
        checksums.write_text(m.hashlib.sha256(archive.read_bytes()).hexdigest()+'  '+m.ASSET)
        return archive,checksums

    def test_read_verified_nullable_source(self):
        data,_=m.read_catalog(*self.archive())
        engine=next(r for r in data['entities'] if r[0]=='engine')
        self.assertIsNone(json.loads(engine[-1])['capacity'])
        self.assertEqual(len(data['seasonal']),3)

    def test_read_rejects_duplicate_identity(self):
        def mutate(base):base['f1db-chassis.json']*=2
        with self.assertRaisesRegex(ValueError,'duplicate'):m.read_catalog(*self.archive(mutate))

    def test_read_rejects_unknown_manufacturer(self):
        def mutate(base):base['f1db-engines.json'][0]['engineManufacturerId']='missing'
        with self.assertRaisesRegex(ValueError,'Unknown'):m.read_catalog(*self.archive(mutate))

    def test_read_rejects_unknown_season_model(self):
        def mutate(base):base['f1db-seasons-entrants-chassis.json'][0]['chassisId']='missing'
        with self.assertRaisesRegex(ValueError,'seasonal association'):m.read_catalog(*self.archive(mutate))

    def test_checksum_mismatch(self):
        archive,checksums=self.archive();checksums.write_text('a'*64+'  '+m.ASSET)
        with self.assertRaisesRegex(ValueError,'SHA-256 mismatch'):m.read_catalog(archive,checksums)

    def test_hash_canonical_key_order(self):
        self.assertEqual(m.content_hash({'a':1,'b':None}),m.content_hash({'b':None,'a':1}))
        self.assertNotEqual(m.content_hash({'a':0}),m.content_hash({'a':None}))

    def test_nonfinite_rejected(self):
        with self.assertRaises(ValueError): m.content_hash({'power':float('nan')})

    def test_dataset_temporal_scope_and_unknowns(self):
        out=m.dataset(self.data(),'a'*64)
        self.assertEqual(out['entities'][0]['observed_season_years'],[1950])
        self.assertNotIn('wins',out['entities'][0])
        self.assertIn('not historical significance',out['research_priority_100']['method'])

    def test_no_fabricated_race_fitment(self):
        sql=m.build_sql(self.data(),'a'*64)
        insert=sql.split('INSERT INTO historical_result_technical_associations(')[1].split('ON CONFLICT(result_id,release_id)')[0]
        self.assertNotIn('chassis_id',insert)
        self.assertNotIn('engine_id',insert)

    def test_sql_fails_closed_and_transactional(self):
        sql=m.build_sql(self.data(),'a'*64)
        for guard in ['BEGIN;', 'COMMIT;', 'pg_advisory_xact_lock', 'Technical snapshot drift', 'Missing or mismatched historical results', 'Season technical snapshot drift', 'r.sha256=']:
            self.assertIn(guard,sql)
        with self.assertRaises(ValueError): m.build_sql(self.data(),"'"*64)

    def test_sql_no_editorial_approval(self):
        sql=m.build_sql(self.data(),'a'*64)
        self.assertNotIn('technical_specification_assertions',sql)
        self.assertNotIn('published',sql)

    def test_committed_dataset_exact_catalogue(self):
        out=json.loads((ROOT/'data/technical-catalog/f1db-v2026.17.0.json').read_text())
        counts={kind:sum(e['kind']==kind for e in out['entities']) for kind in m.COLLECTIONS}
        self.assertEqual(counts,{'chassis':1153,'engine':424,'engine_manufacturer':78,'tyre_manufacturer':9})
        self.assertEqual(len(set(out['research_priority_100']['ids'])),100)
        for e in out['entities']:
            self.assertEqual(e['content_hash'],m.content_hash(e['source_fields']))
            self.assertEqual(e['observed_season_years'],sorted(set(e['observed_season_years'])))


if __name__=='__main__': unittest.main()
