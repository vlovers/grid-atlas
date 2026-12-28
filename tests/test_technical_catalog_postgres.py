"""Opt-in real PostgreSQL contracts; explicit disposable DB and rollback-only writes.

GRID_ATLAS_TECHNICAL_TEST_DATABASE_URL must point at the disposable archive.
The real pinned importer must have completed before this test runs.
"""
import os
from pathlib import Path
import sys
import time
import subprocess
import unittest

URL=os.environ.get('GRID_ATLAS_TECHNICAL_TEST_DATABASE_URL')


@unittest.skipUnless(URL,'requires explicit disposable technical-catalog database')
class TechnicalPostgresTests(unittest.TestCase):
    def query(self,sql,success=True):
        result=subprocess.run(['psql',URL,'-X','-A','-t','-v','ON_ERROR_STOP=1'],input=sql,capture_output=True,text=True)
        if success:self.assertEqual(result.returncode,0,result.stderr)
        else:self.assertNotEqual(result.returncode,0,'expected database guard rejection')
        return result.stdout.strip(),result.stderr

    def test_real_counts(self):
        out,_=self.query("SELECT (SELECT count(*) FROM historical_technical_entities), (SELECT count(*) FROM historical_season_technical_associations), (SELECT count(*) FROM historical_result_technical_associations)")
        self.assertEqual(out,'1664|6274|27665')

    def test_no_inferred_race_chassis_or_engine(self):
        out,_=self.query('SELECT count(*) FROM historical_result_technical_associations WHERE chassis_id IS NOT NULL OR engine_id IS NOT NULL')
        self.assertEqual(out,'0')

    def test_wrong_link_kind_rejected(self):
        _,err=self.query("BEGIN; UPDATE historical_result_technical_associations SET engine_manufacturer_id=(SELECT min(id) FROM historical_technical_entities WHERE entity_kind='chassis') WHERE result_id=(SELECT min(result_id) FROM historical_result_technical_associations); ROLLBACK",False)
        self.assertIn('kind/release mismatch',err)

    def test_snapshot_edit_rejected(self):
        _,err=self.query("BEGIN; UPDATE historical_technical_entities SET source_payload='{}' WHERE id=(SELECT min(id) FROM historical_technical_entities); ROLLBACK",False)
        self.assertIn('immutable',err)

    def test_source_kind_rejected(self):
        _,err=self.query("BEGIN; UPDATE historical_technical_entities SET entity_kind='engine' WHERE id=(SELECT min(id) FROM historical_technical_entities WHERE entity_kind='chassis'); ROLLBACK",False)
        self.assertIn('immutable',err)

    def test_result_identity_mutation_invalidates_observation(self):
        out,_=self.query("""BEGIN;
CREATE TEMP TABLE target AS SELECT result_id FROM historical_result_technical_associations ORDER BY result_id LIMIT 1;
UPDATE historical_race_results SET driver_id=(SELECT max(id) FROM historical_drivers) WHERE id=(SELECT result_id FROM target);
SELECT count(*) FROM historical_result_technical_associations WHERE result_id=(SELECT result_id FROM target);
ROLLBACK;""")
        self.assertIn('\n0\n',out)

    def test_concurrent_result_reassignment_waits_for_snapshot(self):
        archive=os.environ.get('GRID_ATLAS_TECHNICAL_TEST_ARCHIVE')
        checksums=os.environ.get('GRID_ATLAS_TECHNICAL_TEST_CHECKSUMS')
        if not archive or not checksums:self.skipTest('requires explicit pinned test archive/checksums')
        sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'packages/data-importer'))
        import import_technical_catalog as importer
        data,digest=importer.read_catalog(archive,checksums)
        sql="SET application_name='technical_snapshot_concurrency_test';\n"+importer.build_sql(data,digest).replace('COMMIT;','SELECT pg_sleep(5);\nCOMMIT;')
        proc=subprocess.Popen(['psql',URL,'-X','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,text=True)
        proc.stdin.write(sql);proc.stdin.close()
        try:
            sleeping=False
            for _ in range(200):
                out,_=self.query("SELECT count(*) FROM pg_stat_activity WHERE application_name='technical_snapshot_concurrency_test' AND wait_event='PgSleep'")
                if out=='1':sleeping=True;break
                if proc.poll() is not None:break
                time.sleep(0.1)
            self.assertTrue(sleeping,'snapshot did not reach precommit synchronization point')
            _,err=self.query("BEGIN; SET LOCAL lock_timeout='200ms'; UPDATE historical_race_results SET driver_id=(SELECT max(id) FROM historical_drivers) WHERE id=(SELECT min(result_id) FROM historical_result_technical_associations); ROLLBACK",False)
            self.assertIn('lock timeout',err)
            self.assertEqual(proc.wait(timeout=30),0,proc.stderr.read())
        finally:
            if proc.poll() is None:proc.terminate();proc.wait(timeout=10)
            proc.stderr.close()

    def test_hash_preserving_relational_drift_rejected_on_reimport(self):
        archive=os.environ.get('GRID_ATLAS_TECHNICAL_TEST_ARCHIVE')
        checksums=os.environ.get('GRID_ATLAS_TECHNICAL_TEST_CHECKSUMS')
        if not archive or not checksums:self.skipTest('requires explicit pinned test archive/checksums')
        sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'packages/data-importer'))
        import import_technical_catalog as importer
        data,digest=importer.read_catalog(archive,checksums)
        cases=[
          ("UPDATE historical_result_technical_associations SET engine_manufacturer_id=(SELECT max(id) FROM historical_technical_entities WHERE entity_kind='engine_manufacturer') WHERE result_id=(SELECT min(result_id) FROM historical_result_technical_associations);",'Result technical relational snapshot drift'),
          ("UPDATE historical_season_technical_associations SET engine_manufacturer_id=(SELECT max(id) FROM historical_technical_entities WHERE entity_kind='engine_manufacturer') WHERE id=(SELECT min(id) FROM historical_season_technical_associations);",'Season technical relational snapshot drift'),
        ]
        for corruption,message in cases:
            with self.subTest(message=message):
                result=subprocess.run(['psql',URL,'-X','-v','ON_ERROR_STOP=1'],input='BEGIN;\n'+corruption+'\n'+importer.build_sql(data,digest),capture_output=True,text=True)
                self.assertNotEqual(result.returncode,0)
                self.assertIn(message,result.stderr)

    def test_all_source_identity_and_release_links(self):
        out,_=self.query("""SELECT count(*) FROM historical_technical_entities t JOIN external_identities e ON e.id=t.external_identity_id
JOIN source_releases r ON r.id=t.release_id WHERE e.entity_kind<>t.entity_kind OR e.source_id<>r.source_id""")
        self.assertEqual(out,'0')


if __name__=='__main__':unittest.main()
