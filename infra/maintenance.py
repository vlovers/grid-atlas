#!/usr/bin/env python3
"""Container maintenance: existing migrations/imports, scoped grants, encrypted backups.

No editor enrollment, content approval or automatic publication operation is added.
"""
import hashlib
import json
import os
from pathlib import Path
import re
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
        # rclone's provider credentials stay in a mounted file, never process arguments.
        for path in (final,BACKUPS/(filename+'.sha256')):
            result=subprocess.run(['rclone','--config','/run/secrets/rclone_config','copyto',str(path),remote.rstrip('/')+'/'+os.environ['ATLAS_ENVIRONMENT']+'/'+path.name],capture_output=True)
            if result.returncode: raise ValueError('Off-host backup copy failed')
    state=dict(completed_at=time.time(),file=filename,sha256=digest,bytes=final.stat().st_size,
               offsite_copied=bool(remote),release_sha=os.environ.get('GRID_ATLAS_RELEASE_SHA'))
    temporary=BACKUPS/'last-success.partial';temporary.write_text(json.dumps(state));temporary.replace(BACKUPS/'last-success.json')
    # Never prune unless dump/encryption and configured off-site copy all succeeded.
    for old in sorted(BACKUPS.glob('grid-atlas-*.dump.age'),reverse=True)[int(os.environ.get('BACKUP_KEEP','14')):]:
        old.unlink();old.with_name(old.name+'.sha256').unlink(missing_ok=True)
    log('backup_completed',**state)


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


def monitor():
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
        state=dict(checked_at=time.time(),healthy=not problems,problems=problems,disk_used_fraction=round(used,3))
        Path('/tmp/monitor.json').write_text(json.dumps(state))
        log('monitor_probe',**state)
        webhook=Path(os.environ['ALERT_WEBHOOK_FILE']).read_text().strip()
        if problems and webhook:
            if not webhook.startswith('https://'): raise ValueError('Alert webhook must use HTTPS')
            try:
                with urlopen(Request(webhook,data=json.dumps(state).encode(),headers={'Content-Type':'application/json'}),timeout=10): pass
            except Exception: log('alert_delivery_failed')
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
