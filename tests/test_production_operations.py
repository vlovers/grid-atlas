"""Release safety boundaries independent of Docker availability."""
import http.server
import importlib.util
import json
import os
from pathlib import Path
import socket
import tempfile
import threading
import unittest
import unittest.mock

spec=importlib.util.spec_from_file_location('production_ops',Path(__file__).resolve().parents[1]/'infra/ops.py')
ops=importlib.util.module_from_spec(spec)
spec.loader.exec_module(ops)
spec=importlib.util.spec_from_file_location('production_maintenance',Path(__file__).resolve().parents[1]/'infra/maintenance.py')
maintenance=importlib.util.module_from_spec(spec)
spec.loader.exec_module(maintenance)


class ProductionSafety(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name);(self.root/'secrets').mkdir(mode=0o700)
        for name in ('admin_password','owner_password','runtime_password','backup_password','backup_identity','rclone_config','alert_webhook','heartbeat_url'):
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

    def deployment(self,**values):
        self.values.update(values)
        path=self.root/'config.env';path.write_text(''.join(k+'='+v+'\n' for k,v in self.values.items()))
        deployment=ops.Deployment(path);self.steps=[]
        deployment.tool=lambda *args,service='tools',**kwargs: self.steps.append(args[0])
        deployment.compose=lambda *args,**kwargs: self.steps.append(args[0])
        deployment.activate=lambda: self.steps.append('activate '+deployment.values['RELEASE_SHA'][0])
        return deployment

    def release_state(self,schema,backup=None):
        images={};state=dict(current=dict(sha='a'*40,schema='new',images=images),previous=dict(sha='b'*40,schema=schema,images=images))
        if backup: state['backup']=backup
        (self.root/'release-state.json').write_text(json.dumps(state))

    def test_schema_change_returns_only_together_with_its_backup(self):
        deployment=self.deployment();self.release_state('old')
        with self.assertRaisesRegex(ValueError,'--with-database'): deployment.rollback()
        with self.assertRaisesRegex(ValueError,'No backup is recorded'): deployment.rollback(with_database=True)
        self.assertEqual(self.steps,[])
        self.release_state('old','x.dump.age');deployment.rollback(with_database=True)
        self.assertEqual(self.steps,['restore','stop','promote','activate b'])

    def test_accepted_release_can_always_return_to_the_one_before_it(self):
        gate=dict(owner_authorized=True,redesign_approved=True,issue_104_gates_passed=True,media_rights_verified=True,
            restore_drill_passed=True,monitoring_configured=True,release_sha='a'*40)
        (self.root/'owner-release-gates.json').write_text(json.dumps(gate))
        deployment=self.deployment(BIND_ADDRESS='0.0.0.0',ALLOW_PUBLIC_DEPLOYMENT='PUBLISH_AFTER_REDESIGN_APPROVAL')
        self.release_state('new');deployment.rollback()
        self.assertEqual(self.steps,['activate b'])

    def test_only_cloudflare_may_name_the_reader(self):
        self.deployment().render();direct=(self.root/'nginx.conf').read_text()
        self.assertNotIn('set_real_ip_from',direct);self.assertNotRegex(direct,'@[A-Z_]+@')
        self.deployment(EDGE='cloudflare').render();edge=(self.root/'nginx.conf').read_text()
        self.assertIn('real_ip_header CF-Connecting-IP;',edge);self.assertIn('if ($from_edge = 0) { return 403; }',edge)
        self.assertNotIn('set_real_ip_from 172.16',edge);self.assertNotRegex(edge,'@[A-Z_]+@')

    def test_photographs_keep_their_address_and_unsafe_storage_is_refused(self):
        self.deployment(MEDIA_ORIGIN='https://photos.example.org/atlas').render();text=(self.root/'nginx.conf').read_text()
        for expected in ('rewrite ^ /atlas$uri break;','proxy_ssl_verify on;','= @release_media'): self.assertIn(expected,text)
        for bad in ('https://photos.example.org/','https://a;return 200','ftp://photos.example.org'):
            with self.subTest(bad=bad),self.assertRaises(ValueError): ops.validate(dict(self.values,MEDIA_ORIGIN=bad))
        with self.assertRaises(ValueError): ops.validate(dict(self.values,ATLAS_ENVIRONMENT='staging',MEDIA_ORIGIN='http://photos.example.org'))
        with self.assertRaises(ValueError): ops.validate(dict(self.values,OFFSITE_REMOTE='--config=/etc/passwd'))

    def test_only_registered_photographs_are_uploaded(self):
        deployment=self.deployment();root=ops.ROOT;self.addCleanup(setattr,ops,'ROOT',root);ops.ROOT=self.root
        registry=self.root/'apps/web/src/components/media/publication.json';registry.parent.mkdir(parents=True);registry.write_text('{"assets":[]}');(registry.parent/'renditions.json').write_text('{"schema_version":1,"records":{}}')
        deployment.media_sync();self.assertEqual(self.steps,[])
        photo=self.root/'apps/web/public/media/a.webp';photo.parent.mkdir(parents=True);photo.write_bytes(b'candidate')
        with self.assertRaisesRegex(ValueError,'approved registry'): deployment.media_sync()
        digest=ops.hashlib.sha256(b'candidate').hexdigest()
        registry.write_text(json.dumps(dict(assets=[dict(id='a',status='verified',content_sha256=digest,delivery=dict(local_path='/media/a.webp'))])))
        deployment.media_sync();self.assertEqual(self.steps,['run'])
        small=self.root/'apps/web/public/media/w384/a.webp';small.parent.mkdir();small.write_bytes(b'small')
        with self.assertRaisesRegex(ValueError,'approved registry'): deployment.media_sync()
        sizes=dict(schema_version=1,records=dict(a=dict(source_sha256=digest,files=[dict(path='/media/w384/a.webp',sha256=ops.hashlib.sha256(b'small').hexdigest())])))
        (registry.parent/'renditions.json').write_text(json.dumps(sizes));deployment.media_sync();self.assertEqual(self.steps,['run','run'])
        sizes['records']['a']['source_sha256']='0'*64;(registry.parent/'renditions.json').write_text(json.dumps(sizes))
        with self.assertRaisesRegex(ValueError,'not published'): deployment.media_sync()

    def test_secret_values_need_https_and_stay_private(self):
        deployment=self.deployment()
        with self.assertRaises(ValueError): deployment.set_secret('alert_webhook','http://example.org/hook')
        deployment.set_secret('alert_webhook',' https://example.org/hook\n')
        path=self.root/'secrets/alert_webhook';self.assertEqual(path.read_text(),'https://example.org/hook');self.assertEqual(path.stat().st_mode&0o777,0o600)

    def test_alerts_tell_changes_once(self):
        alerts=maintenance.Alerts()
        self.assertIsNone(alerts.message([],0))
        self.assertEqual(alerts.message(['web'],60),'Problems: web');alerts.delivered(['web'],60)
        self.assertIsNone(alerts.message(['web'],120));self.assertIn('web',alerts.message(['web'],60+6*3600))
        self.assertEqual(alerts.message([],180),'Recovered: web');alerts.delivered([],180);self.assertIsNone(alerts.message([],240))

    def test_alert_reaches_the_receiver_with_text_and_state(self):
        received=[]
        class Receiver(http.server.BaseHTTPRequestHandler):
            def do_POST(self):
                received.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))));self.send_response(204);self.end_headers()
            def log_message(self,*args): pass
        server=http.server.HTTPServer(('127.0.0.1',0),Receiver);self.addCleanup(server.server_close)
        thread=threading.Thread(target=server.handle_request);thread.start()
        with unittest.mock.patch.dict(os.environ,ATLAS_ENVIRONMENT='staging'):
            maintenance.post_alert(f'http://127.0.0.1:{server.server_port}/','Problems: web',dict(problems=['web']))
        thread.join(5);self.assertEqual(received,[dict(problems=['web'],text='Grid Atlas staging. Problems: web',content='Grid Atlas staging. Problems: web')])

    def test_server_errors_are_counted_for_five_minutes(self):
        listener=socket.socket(socket.AF_INET,socket.SOCK_DGRAM);self.addCleanup(listener.close);listener.bind(('127.0.0.1',0));listener.setblocking(False)
        with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as sender:
            for _ in range(7): sender.sendto(b'{"status":502}',listener.getsockname())
        seen=[];self.assertEqual(maintenance.server_errors(listener,seen,1000),7);self.assertEqual(maintenance.server_errors(listener,seen,1301),0)

    def test_repository_holds_no_private_keys(self):
        found=ops.subprocess.run(['git','grep','-lIE','AGE-SECRET-KEY-1[A-Z0-9]{20}|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----[[:space:]]*$|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36}'],
            cwd=Path(__file__).resolve().parents[1],capture_output=True,text=True).stdout
        self.assertEqual(found,'')


if __name__=='__main__': unittest.main()
