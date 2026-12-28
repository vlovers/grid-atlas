"""Release safety boundaries independent of Docker availability."""
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest

spec=importlib.util.spec_from_file_location('production_ops',Path(__file__).resolve().parents[1]/'infra/ops.py')
ops=importlib.util.module_from_spec(spec)
spec.loader.exec_module(ops)


class ProductionSafety(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name);(self.root/'secrets').mkdir(mode=0o700)
        for name in ('admin_password','owner_password','runtime_password','backup_password','backup_identity','rclone_config','alert_webhook'):
            path=self.root/'secrets'/name;path.write_text('test-only');path.chmod(0o600)
        self.values=dict(DEPLOY_ROOT=str(self.root),COMPOSE_PROJECT_NAME='atlas-test',RELEASE_SHA='a'*40,IMAGE_PREFIX='grid-atlas',
            DEPLOY_UID='1000',DEPLOY_GID='1000',SITE_URL='https://localhost:8443',HTTP_PORT='8080',HTTPS_PORT='8443',
            ATLAS_ENVIRONMENT='local',AGE_RECIPIENT='age1test',BIND_ADDRESS='127.0.0.1')

    def test_safe_local_configuration(self): ops.validate(self.values);ops.public_gate(self.values)

    def test_public_bind_requires_explicit_release_authorization(self):
        self.values['BIND_ADDRESS']='0.0.0.0'
        with self.assertRaisesRegex(ValueError,'disabled'): ops.public_gate(self.values)

    def test_authorization_is_bound_to_candidate_and_all_operational_gates(self):
        self.values.update(BIND_ADDRESS='0.0.0.0',ALLOW_PUBLIC_DEPLOYMENT='PUBLISH_AFTER_REDESIGN_APPROVAL')
        gate=dict(owner_authorized=True,redesign_approved=True,issue_104_gates_passed=True,media_rights_verified=True,
            restore_drill_passed=True,monitoring_configured=True,release_sha='b'*40)
        (self.root/'owner-release-gates.json').write_text(json.dumps(gate))
        with self.assertRaisesRegex(ValueError,'another commit'): ops.public_gate(self.values)
        gate['release_sha']='a'*40;gate['redesign_approved']=False
        (self.root/'owner-release-gates.json').write_text(json.dumps(gate))
        with self.assertRaisesRegex(ValueError,'redesign_approved'): ops.public_gate(self.values)

    def test_reject_root_mutable_tag_credentials_and_origin_mismatch(self):
        for key,value in [('DEPLOY_UID','0'),('RELEASE_SHA','latest'),('SITE_URL','https://user:password@localhost:8443'),
                          ('SITE_URL','https://localhost'),('CIRCUIT_EDITORIAL_UI_ENABLED','yes')]:
            with self.subTest(key=key,value=value),self.assertRaises(ValueError): ops.validate(dict(self.values,**{key:value}))

    def test_production_requires_off_host_backups(self):
        with self.assertRaisesRegex(ValueError,'off-host'): ops.validate(dict(self.values,ATLAS_ENVIRONMENT='production'))

    def test_world_readable_secret_and_symlink_rejected(self):
        path=self.root/'secrets/runtime_password';path.chmod(0o644)
        with self.assertRaisesRegex(ValueError,'permissions'): ops.validate(self.values)
        path.unlink();path.symlink_to(self.root/'secrets/owner_password')
        with self.assertRaises(ValueError): ops.validate(self.values)

    def test_env_is_data_never_shell_input(self):
        path=self.root/'config.env';path.write_text('SITE_URL=$(cat /etc/passwd)\n')
        with self.assertRaises(ValueError): ops.config(path)

    def test_staging_is_not_indexable(self):
        self.values['ATLAS_ENVIRONMENT']='staging'
        path=self.root/'config.env';path.write_text(''.join(k+'='+v+'\n' for k,v in self.values.items()))
        ops.Deployment(path).render()
        rendered=(self.root/'nginx.conf').read_text()
        self.assertIn("X-Robots-Tag 'noindex, nofollow'",rendered)
        self.assertIn('Disallow: /',rendered)
        self.assertNotIn('@STAGING_',rendered)

    def test_archive_upgrade_takes_a_backup_first_and_never_starts_unbootstrapped(self):
        path=self.root/'config.env';path.write_text(''.join(k+'='+v+'\n' for k,v in self.values.items()))
        deployment=ops.Deployment(path);steps=[]
        deployment.tool=lambda *args,**kwargs: steps.append(args[0])
        deployment.smoke=lambda: steps.append('smoke')
        deployment.compose=lambda *args,**kwargs: type('R',(),{'stdout':'{"file":"x.dump.age"}'})()
        with self.assertRaisesRegex(ValueError,'Bootstrap first'): deployment.upgrade_archive()
        (self.root/'release-state.json').write_text('{"current":{}}')
        deployment.upgrade_archive()
        self.assertEqual(steps,['backup','import','smoke'])

    def test_production_pins_both_releases_and_never_imports_the_newer_one_into_an_empty_database(self):
        root=Path(__file__).resolve().parents[1]
        text=(root/'infra/maintenance.py').read_text();importer=(root/'packages/data-importer/import_seasons.py').read_text()
        for digest in ('0f1717eaebae646b7ced9ca96f6be3282c1c1d435d0a9d75f2c00f40feb7d2a8','05ed5fda08177dfd69eae523955acbf46c032f5cdf01315388463bcc7f9c681e'):
            self.assertIn(digest,text);self.assertIn(digest,importer)
        self.assertLess(text.index("'scripts/import-f1db.sh',str(baseline"),text.index("'scripts/upgrade-f1db.py'"))


if __name__=='__main__': unittest.main()
