import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('f1db_upgrade', ROOT / 'scripts/upgrade-f1db.py')
upgrade = importlib.util.module_from_spec(spec)
spec.loader.exec_module(upgrade)


class UpgradeContractTests(unittest.TestCase):
    def fixture(self):
        return {'f1db-races.json': [{'id': 1, 'date': '1950-05-13'}],
                'f1db-races-race-results.json': [{'raceId': 1, 'positionDisplayOrder': 1,
                                               'driverId': 'a', 'constructorId': 'b', 'laps': 0}]}

    def test_no_change_is_no_correction(self):
        source = self.fixture()
        self.assertEqual(upgrade.corrections(source, source), ('', []))

    def test_corrections_lock_and_guard_both_revisions_preserving_null(self):
        before = self.fixture()
        after = self.fixture()
        after['f1db-races-race-results.json'][0]['laps'] = None
        sql, changes = upgrade.corrections(before, after)
        self.assertIn('FOR UPDATE OF target', sql)
        self.assertIn('IS NOT DISTINCT FROM', sql)
        self.assertIn('laps=NULL', sql)
        self.assertIn('RAISE EXCEPTION', sql)
        self.assertEqual(changes[0]['fields'], ['laps'])
        self.assertNotIn('content_', sql)

    def test_removed_slots_and_changed_subjects_abort(self):
        for mutation in ('remove', 'identity'):
            source, target = self.fixture(), self.fixture()
            if mutation == 'remove':
                target['f1db-races-race-results.json'] = []
            else:
                target['f1db-races-race-results.json'][0]['driverId'] = 'different'
            with self.assertRaises(ValueError):
                upgrade.corrections(source, target)

    def test_sql_literals_and_transaction_boundary(self):
        self.assertEqual(upgrade.literal("O'Brien\\test"), "E'O''Brien\\\\test'")
        self.assertEqual(upgrade.transaction_part('\\set ON_ERROR_STOP on\nBEGIN;\nSELECT 1;\nCOMMIT;'), '\n\nSELECT 1;\n')


@unittest.skipUnless(os.environ.get('F1DB_BASELINE_ARCHIVE') and os.environ.get('F1DB_CANDIDATE_ARCHIVE') and os.environ.get('DATABASE_URL'), 'opt-in real archive + disposable PostgreSQL')
class UpgradePostgresTests(unittest.TestCase):
    def test_atomic_repeatable_upgrade_and_conflict_rollback(self):
        schema = 'upgrade_test_' + uuid.uuid4().hex
        base_env = dict(os.environ, PGOPTIONS='-c search_path=' + schema)
        base_env.pop('F1DB_RELEASE', None)
        def sql(query, scoped=True):
            return subprocess.check_output(['psql', os.environ['DATABASE_URL'], '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', query], env=base_env if scoped else os.environ, text=True).strip()
        sql('CREATE SCHEMA ' + schema, False)
        self.addCleanup(lambda: sql('DROP SCHEMA ' + schema + ' CASCADE', False))
        baseline = Path(os.environ['F1DB_BASELINE_ARCHIVE'])
        candidate = Path(os.environ['F1DB_CANDIDATE_ARCHIVE'])
        subprocess.run(['bash', 'scripts/import-f1db.sh', str(baseline), str(baseline.with_name('checksums_sha256.txt'))], cwd=ROOT, env=base_env, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        identity_sql = "SELECT md5(string_agg(row_to_json(t)::text,'' ORDER BY id)) FROM (SELECT id,external_identity_id,display_name FROM historical_drivers) t"
        sql("UPDATE historical_drivers SET display_name='Synthetic curated name' WHERE id=1")
        identity_before = sql(identity_sql)
        other_identities = {}
        for table in ('historical_constructors','historical_circuits','historical_entrants','historical_races'):
            columns = 'id,external_identity_id' if table=='historical_races' else 'id,external_identity_id,display_name'
            query = "SELECT md5(string_agg(row_to_json(t)::text,'' ORDER BY id)) FROM (SELECT "+columns+" FROM "+table+") t"
            other_identities[table] = (query,sql(query))
        refused = subprocess.run(['bash','scripts/import-f1db.sh',str(candidate),str(candidate.with_name('checksums_sha256.txt'))],cwd=ROOT,env=dict(base_env,F1DB_RELEASE='v2026.23.0'),text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        self.assertNotEqual(refused.returncode,0)
        self.assertIn('Use scripts/upgrade-f1db.py',refused.stderr)
        # Include genuine test-only editorial records to prove exact bodies/statuses survive.
        sql("INSERT INTO content_claims(subject_driver_id,statement) SELECT min(id),'Synthetic upgrade fixture' FROM historical_drivers")
        editorial_sql = "SELECT md5(string_agg(row_to_json(t)::text,'' ORDER BY id)) FROM content_claims t"
        editorial_before = sql(editorial_sql)
        # A local correction must prevent every candidate-stage write, including new identities.
        sql("UPDATE historical_race_results SET reason_retired='LOCAL CORRECTION' WHERE id=(SELECT rr.id FROM historical_race_results rr JOIN historical_races r ON r.id=rr.race_id JOIN external_identities e ON e.id=r.external_identity_id WHERE e.external_id='453' AND rr.position_display_order=25)")
        # Race 453 changes position/laps, so modify the source-changed column too.
        sql("UPDATE historical_race_results SET laps=9999 WHERE id=(SELECT rr.id FROM historical_race_results rr JOIN historical_races r ON r.id=rr.race_id JOIN external_identities e ON e.id=r.external_identity_id WHERE e.external_id='453' AND rr.position_display_order=25)")
        state_sql = "SELECT json_build_array((SELECT count(*) FROM historical_drivers),(SELECT count(*) FROM source_releases),(SELECT sum(laps) FROM historical_race_results))"
        state_before = sql(state_sql)
        with tempfile.TemporaryDirectory() as tmp:
            command = ['python3','scripts/upgrade-f1db.py','--baseline',str(baseline),'--archive',str(candidate),'--checksums',str(candidate.with_name('checksums_sha256.txt')),'--report',tmp+'/report.json','--apply']
            failed = subprocess.run(command,cwd=ROOT,env=base_env,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
            self.assertNotEqual(failed.returncode,0)
            self.assertIn('conflicts with missing or curated data',failed.stderr)
            self.assertEqual(sql(state_sql),state_before)
            # Restore baseline values from the real source, then apply twice.
            before = upgrade.load(baseline,'v2026.17.0')
            row = next(r for r in before['f1db-races-race-results.json'] if r['raceId']==453 and r['positionDisplayOrder']==25)
            sql("UPDATE historical_race_results SET laps="+upgrade.literal(row.get('laps'))+",reason_retired="+upgrade.literal(row.get('reasonRetired'))+" WHERE id=(SELECT rr.id FROM historical_race_results rr JOIN historical_races r ON r.id=rr.race_id JOIN external_identities e ON e.id=r.external_identity_id WHERE e.external_id='453' AND rr.position_display_order=25)")
            for _ in range(2):
                subprocess.run(command,cwd=ROOT,env=base_env,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
                self.assertTrue(json.loads(Path(tmp+'/report.json').read_text())['applied'])
            self.assertEqual(sql("SELECT count(*) FROM historical_race_results"),'27797')
            self.assertEqual(sql("SELECT count(DISTINCT r.id) FROM historical_races r JOIN historical_race_results rr ON rr.race_id=r.id WHERE r.season_year=2026"),'23')
            self.assertEqual(sql("SELECT count(*) FROM historical_drivers"),'921')
            # Baseline identities are preserved; four additions are excluded from comparison.
            self.assertEqual(sql(identity_sql.replace('FROM historical_drivers)', 'FROM historical_drivers WHERE id<=917)')),identity_before)
            self.assertEqual(sql(editorial_sql),editorial_before)
            for query,before in other_identities.values():
                self.assertEqual(sql(query),before)
            target = upgrade.load(candidate,'v2026.23.0')
            query = """SELECT json_agg(json_build_object('raceId',er.external_id::int,
              'positionDisplayOrder',rr.position_display_order,'driverId',ed.external_id,
              'constructorId',ec.external_id,'positionNumber',rr.position_number,
              'positionText',rr.position_text,'driverNumber',rr.driver_number,'laps',rr.laps,
              'points',rr.points,'reasonRetired',rr.reason_retired,'sharedCar',rr.shared_car))
              FROM historical_race_results rr JOIN historical_races r ON r.id=rr.race_id
              JOIN external_identities er ON er.id=r.external_identity_id
              JOIN historical_drivers d ON d.id=rr.driver_id JOIN external_identities ed ON ed.id=d.external_identity_id
              JOIN historical_constructors c ON c.id=rr.constructor_id JOIN external_identities ec ON ec.id=c.external_identity_id"""
            actual = {(r['raceId'],r['positionDisplayOrder']):r for r in json.loads(sql(query))}
            expected = target['f1db-races-race-results.json']
            differences = [(r['raceId'],r['positionDisplayOrder']) for r in expected
                           if any(actual[(r['raceId'],r['positionDisplayOrder'])].get(k)!=r.get(k)
                                  for k in actual[(r['raceId'],r['positionDisplayOrder'])])]
            self.assertFalse(differences[:5], 'Every normalized result field must match .23')
            refused = subprocess.run(['bash','scripts/import-f1db.sh',str(baseline),str(baseline.with_name('checksums_sha256.txt'))],cwd=ROOT,env=base_env,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
            self.assertNotEqual(refused.returncode,0)
            self.assertIn('Refusing downgrade',refused.stderr)
