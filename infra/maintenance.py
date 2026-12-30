#!/usr/bin/env python3
"""Container maintenance: existing migrations/imports, scoped grants, encrypted backups.

No editor enrollment, content approval or automatic publication operation is added.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import ssl
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from urllib.request import Request, urlopen

os.umask(0o077)
BACKUPS=Path('/backups')
ARCHIVE=Path('/archive')
# Page addresses carry database numbers. They stay the same only when the baseline is imported once and then upgraded:
# a direct import of the newer release into an empty database gives 616 drivers other addresses.
BASELINE='v2026.17.0'
RELEASE='v2026.23.0'
ARCHIVE_SHA={BASELINE:'0f1717eaebae646b7ced9ca96f6be3282c1c1d435d0a9d75f2c00f40feb7d2a8',
             RELEASE:'05ed5fda08177dfd69eae523955acbf46c032f5cdf01315388463bcc7f9c681e'}


def log(event, **fields):
    print(json.dumps(dict(time=datetime.now(timezone.utc).isoformat(),event=event,**fields)),flush=True)


def run(args, **kwargs):
    return subprocess.run(args,check=True,**kwargs)


def connection(user=None, database=None, password_file=None):
    user=user or os.environ['PGUSER']
    database=database or os.environ['PGDATABASE']
    if not re.fullmatch(r'[a-z][a-z0-9_]{1,60}',database): raise ValueError('Invalid database name')
    password=Path(password_file or os.environ['PASSWORD_FILE']).read_text().strip()
    if len(password)<32 or any(c in password for c in '\n:\\'): raise ValueError('Invalid password file')
    handle=tempfile.NamedTemporaryFile(mode='w',prefix='pgpass-',delete=False)
    handle.write(f"postgres:5432:*:{user}:{password}\n");handle.close()
    os.environ['PGPASSFILE']=handle.name
    os.environ['PGUSER']=user
    os.environ['PGHOST']='postgres'
    os.environ['PGDATABASE']=database
    os.environ['DATABASE_URL']=f'postgresql://{user}@postgres:5432/{database}'
    return handle.name


def sql(statement):
    return subprocess.check_output(['psql','-XAt','-v','ON_ERROR_STOP=1','-c',statement],text=True).strip()


def grants():
    # No blanket ALL TABLES/FUNCTIONS grants: private circuit principals/receipts stay private.
    sql('GRANT CONNECT ON DATABASE '+os.environ['PGDATABASE']+' TO grid_reader,grid_backup')
    sql("""DO $$ DECLARE r record; BEGIN
      FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND
        (tablename LIKE 'historical_%' OR tablename IN ('data_sources','external_identities','source_releases',
         'source_observations','content_sources','content_articles','content_claims','content_article_claims',
         'content_claim_evidence','schema_migrations')) LOOP
        EXECUTE format('GRANT SELECT ON TABLE public.%I TO grid_reader',r.tablename);
      END LOOP;
      END $$;
      GRANT SELECT ON circuit_editorial_public_articles TO grid_reader;
      GRANT EXECUTE ON FUNCTION circuit_editorial_public_payload(bigint) TO grid_reader;""")
    log('runtime_read_grants_applied')


def fetch_archive(release):
    folder=ARCHIVE/release;folder.mkdir(parents=True,exist_ok=True)
    for filename in ('checksums_sha256.txt','f1db-json-splitted.zip'):
        destination=folder/filename
        if destination.exists(): continue
        partial=destination.with_suffix(destination.suffix+'.partial')
        run(['curl','--fail','--location','--retry','3','--proto','=https','--tlsv1.2',
             f'https://github.com/f1db/f1db/releases/download/{release}/{filename}','-o',str(partial)])
        partial.replace(destination)
    if hashlib.file_digest((folder/'f1db-json-splitted.zip').open('rb'),'sha256').hexdigest()!=ARCHIVE_SHA[release]:
        raise ValueError('Pinned archive checksum mismatch')
    log('pinned_archive_verified',release=release,sha256=ARCHIVE_SHA[release])
    return folder


def held_releases():
    if sql("SELECT to_regclass('public.source_releases') IS NOT NULL")!='t': return []
    return sql("SELECT r.release_tag FROM source_releases r JOIN data_sources s ON s.id=r.source_id WHERE s.slug='f1db' ORDER BY 1").split()


def import_archive():
    """Bring any database to the pinned release: empty, holding the baseline, or already there. One transaction does the upgrade."""
    baseline,candidate=fetch_archive(BASELINE),fetch_archive(RELEASE)
    held=held_releases()
    if set(held)-{BASELINE,RELEASE}: raise ValueError('Unknown archive release in this database')
    identities=Path('/tmp/identities-before.json')
    if RELEASE not in held:
        run(['bash','scripts/import-f1db.sh',str(baseline/'f1db-json-splitted.zip'),str(baseline/'checksums_sha256.txt')])
        verify_archive(BASELINE,'--save-ids',str(identities))
    else:
        run(['python3','packages/database/scripts/migrate.py'])
        verify_archive(RELEASE,'--save-ids',str(identities))
    run(['python3','scripts/upgrade-f1db.py','--baseline',str(baseline/'f1db-json-splitted.zip'),'--archive',str(candidate/'f1db-json-splitted.zip'),
         '--checksums',str(candidate/'checksums_sha256.txt'),'--report','/tmp/upgrade-report.json','--apply'],stdout=subprocess.DEVNULL)
    grants()
    verify_archive(RELEASE,'--ids',str(identities))
    log('archive_ready',release=RELEASE,previously=held)


def verify_archive(release,*args):
    run(['python3','scripts/verify-archive-release.py','--archive',str(ARCHIVE/release/'f1db-json-splitted.zip'),'--release',release,*args],
        stdout=subprocess.DEVNULL)
    log('archive_matches_source',release=release)


def backup():
    if os.environ.get('ATLAS_ENVIRONMENT')=='production' and not os.environ.get('OFFSITE_REMOTE'):
        raise ValueError('Production backup requires an off-host destination')
    recipient=os.environ['AGE_RECIPIENT']
    if not recipient.startswith('age1'): raise ValueError('Age recipient required')
    if int(sql('SELECT count(*) FROM historical_constructors'))!=187 or int(sql('SELECT count(*) FROM historical_circuits'))!=78:
        raise ValueError('Archive incomplete; refusing a misleading successful backup')
    BACKUPS.mkdir(exist_ok=True)
    filename=datetime.now(timezone.utc).strftime('grid-atlas-%Y%m%dT%H%M%S%fZ.dump.age')
    final=BACKUPS/filename;partial=BACKUPS/(filename+'.partial')
    # ACLs are security data: dropping them would reopen SECURITY DEFINER functions to PUBLIC on restore.
    dump=subprocess.Popen(['pg_dump','--format=custom','--no-owner'],stdout=subprocess.PIPE)
    try:
        with partial.open('wb') as output:
            encrypted=subprocess.run(['age','--recipient',recipient],stdin=dump.stdout,stdout=output)
            dump.stdout.close()
            if dump.wait()!=0 or encrypted.returncode!=0: raise ValueError('Backup pipeline failed')
            output.flush();os.fsync(output.fileno())
        partial.replace(final)
    finally:
        if dump.poll() is None: dump.kill();dump.wait()
        partial.unlink(missing_ok=True)
    digest=hashlib.file_digest(final.open('rb'),'sha256').hexdigest()
    (BACKUPS/(filename+'.sha256')).write_text(digest+'\n')
    remote=os.environ.get('OFFSITE_REMOTE','')
    if remote:
        for path in (final,BACKUPS/(filename+'.sha256')):
            rclone('copyto',str(path),remote.rstrip('/')+'/'+os.environ['ATLAS_ENVIRONMENT']+'/'+path.name)
    state=dict(completed_at=time.time(),rows=row_counts(),file=filename,sha256=digest,bytes=final.stat().st_size,
               offsite_copied=bool(remote),release_sha=os.environ.get('GRID_ATLAS_RELEASE_SHA'))
    temporary=BACKUPS/'last-success.partial';temporary.write_text(json.dumps(state));temporary.replace(BACKUPS/'last-success.json')
    # Never prune unless dump/encryption and configured off-site copy all succeeded.
    for old in sorted(BACKUPS.glob('grid-atlas-*.dump.age'),reverse=True)[int(os.environ.get('BACKUP_KEEP','14')):]:
        old.unlink();old.with_name(old.name+'.sha256').unlink(missing_ok=True)
    log('backup_completed',**state)


def row_counts():
    """What a restored copy must hold: every table of the archive and of the editorial work."""
    tables=sql("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1").split()
    return {table:int(sql(f'SELECT count(*) FROM public."{table}"')) for table in tables}


def rclone(*args):
    # Provider credentials stay in the mounted file, never in process arguments; provider messages are not printed.
    if subprocess.run(['rclone','--config','/run/secrets/rclone_config',*args],capture_output=True).returncode:
        raise ValueError('Object storage operation failed')


def fetch_offsite(filename):
    """Bring the newest off-host copy back under another name: the check must prove the copy that survives a lost server."""
    if Path(filename).name!=filename or not filename.endswith('.dump.age'): raise ValueError('Invalid backup filename')
    remote=os.environ.get('OFFSITE_REMOTE','')
    if not remote: raise ValueError('No off-host destination')
    for suffix in ('','.sha256'):
        rclone('copyto',remote.rstrip('/')+'/'+os.environ['ATLAS_ENVIRONMENT']+'/'+filename+suffix,str(BACKUPS/('check-'+filename+suffix)))
    log('offsite_copy_fetched',file=filename)


def finish_restore_check(database):
    """Compare the restored copy with the counts taken at backup time, then drop this temporary database only."""
    if not re.fullmatch(r'grid_restore_check_[0-9]+',database): raise ValueError('Only a temporary check database can be dropped')
    expected=json.loads((BACKUPS/'last-success.json').read_text())['rows']
    path=connection('grid_owner',database,'/run/secrets/owner_password')
    try: found=row_counts()
    finally: Path(path).unlink(missing_ok=True)
    admin=connection('postgres','postgres','/run/secrets/admin_password')
    try: sql(f'DROP DATABASE {database}')
    finally: Path(admin).unlink(missing_ok=True)
    if found!=expected: raise ValueError('Restored copy differs from the backed up database')
    log('restore_check_passed',tables=len(found),rows=sum(found.values()))


def record_restore_check(offsite):
    for path in BACKUPS.glob('check-grid-atlas-*'): path.unlink()
    state=dict(completed_at=time.time(),offsite=offsite=='offsite')
    temporary=BACKUPS/'last-restore-check.partial';temporary.write_text(json.dumps(state));temporary.replace(BACKUPS/'last-restore-check.json')
    log('restore_check_recorded',**state)


def media_upload():
    remote=os.environ.get('MEDIA_REMOTE','')
    if not remote: raise ValueError('MEDIA_REMOTE is not configured')
    # copy never deletes: a photograph of the previous release must survive a rollback.
    rclone('copy','--checksum','--header-upload','Cache-Control: public, max-age=604800','/media',remote.rstrip('/')+'/media')
    rclone('check','--one-way','/media',remote.rstrip('/')+'/media')
    log('media_uploaded',files=sum(p.is_file() for p in Path('/media').rglob('*')))


def restore(filename, database):
    if not re.fullmatch(r'grid_restore_[a-z0-9_]+',database): raise ValueError('Restore only into a new grid_restore_* database')
    if Path(filename).name!=filename or not filename.endswith('.dump.age'): raise ValueError('Invalid backup filename')
    source=BACKUPS/filename
    if hashlib.file_digest(source.open('rb'),'sha256').hexdigest()!=source.with_name(filename+'.sha256').read_text().strip():
        raise ValueError('Backup checksum mismatch')
    # CREATE DATABASE deliberately fails if target already exists. Never drop/overwrite a live database.
    sql(f'CREATE DATABASE {database} OWNER grid_owner')
    sql(f'REVOKE ALL ON DATABASE {database} FROM PUBLIC')
    path=connection('grid_owner',database,'/run/secrets/owner_password')
    decrypted=subprocess.Popen(['age','--decrypt','--identity','/run/secrets/backup_identity',str(source)],stdout=subprocess.PIPE)
    try:
        restored=subprocess.run(['pg_restore','--exit-on-error','--no-owner','--dbname',database],stdin=decrypted.stdout)
        decrypted.stdout.close()
        if decrypted.wait()!=0 or restored.returncode!=0: raise ValueError('Restore failed; isolated target retained for investigation')
        grants()
        log('restore_verified',database=database,drivers=int(sql('SELECT count(*) FROM historical_drivers')),
            constructors=int(sql('SELECT count(*) FROM historical_constructors')),circuits=int(sql('SELECT count(*) FROM historical_circuits')),
            result_rows=int(sql('SELECT count(*) FROM historical_race_results')))
    finally:
        Path(path).unlink(missing_ok=True)
        if decrypted.poll() is None: decrypted.kill();decrypted.wait()


def promote(database):
    if not re.fullmatch(r'grid_restore_[a-z0-9_]+',database): raise ValueError('Only a grid_restore_* database can be promoted')
    for table,least in (('historical_drivers',917),('historical_constructors',187),('historical_circuits',78),('historical_races',1172)):
        count=int(subprocess.check_output(['psql','-XAt','-v','ON_ERROR_STOP=1','-d',database,'-c',f'SELECT count(*) FROM {table}'],text=True))
        if count<least: raise ValueError('Restored database is incomplete')
    kept='grid_replaced_'+datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')
    # Both renames in one transaction: there is never a moment without a grid_atlas database.
    subprocess.run(['psql','-X','-v','ON_ERROR_STOP=1','-d','postgres'],check=True,text=True,stdout=subprocess.DEVNULL,
        input=f'BEGIN;ALTER DATABASE grid_atlas RENAME TO {kept};ALTER DATABASE {database} RENAME TO grid_atlas;COMMIT;')
    log('restored_database_promoted',serving=database,replaced_kept_as=kept)


def backup_health():
    state=json.loads((BACKUPS/'last-success.json').read_text())
    if time.time()-state['completed_at']>90000: raise ValueError('Backup is stale')
    if os.environ.get('ATLAS_ENVIRONMENT')=='production' and not state['offsite_copied']:
        raise ValueError('No off-host backup success')


def restore_check_problem():
    if os.environ.get('ATLAS_ENVIRONMENT')=='local': return None
    path=BACKUPS/'last-restore-check.json'
    if not path.exists(): return 'restore_never_checked'
    return 'restore_check_older_than_8_days' if time.time()-json.loads(path.read_text())['completed_at']>8*86400 else None


def certificate_problem():
    """The certificate the proxy really serves, not the file on disk."""
    try: pem=ssl.get_server_certificate(('proxy',8443),timeout=10)
    except OSError: return 'proxy'
    expires=subprocess.run(['openssl','x509','-noout','-checkend',str(14*86400)],input=pem,text=True,capture_output=True)
    return 'certificate_expires_within_14_days' if expires.returncode else None


class Alerts:
    """One message when something breaks or changes, a reminder every six hours, one message when all is well again."""
    REMIND=6*3600
    def __init__(self): self.known=[];self.sent_at=0
    def message(self,problems,now):
        problems=sorted(problems)
        if problems==self.known and (not problems or now-self.sent_at<self.REMIND): return None
        return 'Recovered: '+', '.join(self.known) if not problems else 'Problems: '+', '.join(problems)
    def delivered(self,problems,now): self.known=sorted(problems);self.sent_at=now


def post_alert(webhook,text,state):
    # "text" and "content" are what common chat webhooks read; other receivers get the full state.
    body=dict(state,text='Grid Atlas '+os.environ['ATLAS_ENVIRONMENT']+'. '+text);body['content']=body['text']
    with urlopen(Request(webhook,data=json.dumps(body).encode(),headers={'Content-Type':'application/json'}),timeout=10): pass


def optional_url(variable):
    value=Path(os.environ[variable]).read_text().strip()
    if value and not value.startswith('https://'): raise ValueError('Alert and heartbeat addresses must use HTTPS')
    return value


def server_errors(listener,seen,now):
    """5xx answers reported by the proxy over UDP: more than five in five minutes is a problem, one is not."""
    while True:
        try: listener.recv(8192)
        except BlockingIOError: break
        seen.append(now)
    seen[:]=[at for at in seen if now-at<300]
    return len(seen)


def monitor():
    listener=socket.socket(socket.AF_INET,socket.SOCK_DGRAM);listener.bind(('0.0.0.0',5514));listener.setblocking(False)
    seen=[];alerts=Alerts();before=[]
    while True:
        problems=[]
        for name,url in [('api','http://api:3001/api/ready'),('web','http://web:3000/uk/sources')]:
            try:
                with urlopen(url,timeout=10) as response:
                    if response.status!=200: problems.append(name)
            except Exception: problems.append(name)
        try: backup_health()
        except Exception: problems.append('backup')
        disk=os.statvfs('/backups');used=1-disk.f_bavail/disk.f_blocks
        if used>0.8: problems.append('disk_over_80_percent')
        # Container health covers what a restart or a deployment depends on; the rest only warns the operator.
        healthy=not problems;failed=server_errors(listener,seen,time.time())
        warnings=[p for p in (certificate_problem(),restore_check_problem(),'server_errors' if failed>5 else None) if p]
        state=dict(checked_at=time.time(),healthy=healthy,problems=problems+warnings,server_errors_5_minutes=failed,disk_used_fraction=round(used,3))
        Path('/tmp/monitor.json').write_text(json.dumps(state))
        log('monitor_probe',**state)
        webhook=optional_url('ALERT_WEBHOOK_FILE')
        # A single failed probe, for instance while a release starts, is not news yet.
        lasting=[p for p in state['problems'] if p in before];before=state['problems'];text=alerts.message(lasting,time.time())
        if webhook and text:
            try: post_alert(webhook,text,state);alerts.delivered(lasting,time.time())
            except Exception: log('alert_delivery_failed')
        # An outside service warns when this signal stops: a dead server cannot report itself.
        heartbeat=optional_url('HEARTBEAT_URL_FILE')
        if healthy and heartbeat:
            try:
                with urlopen(heartbeat,timeout=10): pass
            except Exception: log('heartbeat_failed')
        time.sleep(60)


def main():
    command=sys.argv[1] if len(sys.argv)>1 else 'status'
    if command=='volume-init':
        uid,gid=int(os.environ['DEPLOY_UID']),int(os.environ['DEPLOY_GID'])
        if uid==0 or gid==0: raise ValueError('Deployment uid/gid must be non-root')
        for path in (BACKUPS,ARCHIVE):
            # Drop ownership last: root has CHOWN but deliberately not FOWNER.
            if path.stat().st_uid==0: os.chmod(path,0o700)
            os.chown(path,uid,gid)
        return
    if command=='monitor': return monitor()
    if command=='monitor-health':
        state=json.loads(Path('/tmp/monitor.json').read_text())
        if not state['healthy'] or time.time()-state['checked_at']>120: raise ValueError('Monitoring probe unhealthy/stale')
        return
    if command=='backup-health': return backup_health()
    if command=='fetch-offsite': return fetch_offsite(sys.argv[2])
    if command=='record-restore-check': return record_restore_check(sys.argv[2])
    if command=='media-upload': return media_upload()
    password_path=connection()
    try:
        if command=='migrate': run(['python3','packages/database/scripts/migrate.py']);grants()
        elif command=='import':
            import_archive()
        elif command=='grants': grants()
        elif command=='backup': backup()
        elif command=='backup-loop':
            while True:
                try: backup()
                except Exception: log('backup_failed');time.sleep(300);continue
                time.sleep(86400)
        elif command=='restore': restore(sys.argv[2],sys.argv[3])
        elif command=='promote': promote(sys.argv[2])
        elif command=='finish-restore-check': finish_restore_check(sys.argv[2])
        elif command=='fingerprint':
            tables=['historical_drivers','historical_constructors','historical_circuits','historical_races','historical_race_results','schema_migrations','source_releases']
            fingerprints={table:json.loads(sql(f"SELECT json_build_object('rows',count(*),'md5',md5(string_agg(row_to_json(t)::text,'' ORDER BY row_to_json(t)::text))) FROM {table} t")) for table in tables}
            fingerprints['access_control']=json.loads(sql("""SELECT json_build_object('objects',count(*),'md5',md5(string_agg(item,'' ORDER BY item))) FROM (
              SELECT c.relname||ARRAY(SELECT acl::text FROM unnest(coalesce(c.relacl,acldefault(CASE WHEN c.relkind='S' THEN 's'::"char" ELSE 'r'::"char" END,c.relowner))) acl ORDER BY acl::text)::text item FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'
              UNION ALL SELECT p.oid::regprocedure::text||ARRAY(SELECT acl::text FROM unnest(coalesce(p.proacl,acldefault('f',p.proowner))) acl ORDER BY acl::text)::text FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public') permissions"""))
            print(json.dumps(fingerprints,sort_keys=True))
        elif command=='status':
            log('database_status',drivers=int(sql('SELECT count(*) FROM historical_drivers')),
                constructors=int(sql('SELECT count(*) FROM historical_constructors')),circuits=int(sql('SELECT count(*) FROM historical_circuits')),
                races=int(sql('SELECT count(*) FROM historical_races')),results=int(sql('SELECT count(*) FROM historical_race_results')),
                database_bytes=int(sql('SELECT pg_database_size(current_database())')))
        else: raise ValueError('Unknown maintenance command')
    finally: Path(password_path).unlink(missing_ok=True)


if __name__=='__main__':
    try: main()
    except Exception as error:
        # Do not print subprocess/environment errors which could include provider credentials.
        log('maintenance_failed',category=type(error).__name__)
        sys.exit(1)
