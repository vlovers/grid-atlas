#!/usr/bin/env python3
"""Local rehearsal: previous release -> this release with new migrations and archive -> rollback of code and database -> forward again.

Uses a disposable directory, project and object storage. It never touches another environment.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import time
import ops

STORAGE='rclone/rclone:1.71@sha256:3103526c506266a9ecdf064efe99bf3677d92ef6407af124d8c56b4f49cbaa51'
KEY,SECRET='rehearsal','rehearsal-only-not-a-secret'


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--previous',required=True,help='full commit SHA of the release to upgrade from')
    parser.add_argument('--directory',type=Path,required=True);parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--project',default='grid-atlas-release');parser.add_argument('--port',type=int,default=18543)
    args=parser.parse_args();directory=args.directory.resolve();env=directory/'config.env';times={};previous=directory.with_name(directory.name+'-previous')
    candidate=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ops.ROOT,text=True).strip()
    def step(name,*command,fails=False,**kwargs):
        started=time.time();result=subprocess.run([str(c) for c in command],capture_output=True,text=True,**kwargs)
        times[name]=round(time.time()-started);print(f'{times[name]:4} s  {name}',flush=True)
        if (result.returncode!=0)!=fails: raise SystemExit(f'{name}: unexpected exit {result.returncode}\n{result.stdout[-1500:]}\n{result.stderr[-1500:]}')
        return result.stdout+result.stderr
    def release(sha): env.write_text('\n'.join('RELEASE_SHA='+sha if line.startswith('RELEASE_SHA=') else line for line in env.read_text().splitlines())+'\n')
    def current(name,*command,**kwargs): return step(name,sys.executable,ops.ROOT/'infra/ops.py','--env',env,*command,**kwargs)
    def older(name,*command,**kwargs): return step(name,sys.executable,previous/'infra/ops.py','--env',env,*command,**kwargs)
    def psql(statement): return subprocess.check_output(['docker','exec',args.project+'-postgres-1','psql','-U','postgres','-d','grid_atlas','-XAt','-v','ON_ERROR_STOP=1','-c',statement],text=True).strip()
    def fingerprint():
        deployment=ops.Deployment(env)
        output=deployment.compose('run','--rm','--no-deps','tools','fingerprint',capture_output=True,text=True).stdout
        return json.loads(output.splitlines()[-1])
    def page(path,code='200',show='%{http_code}'):
        seen=subprocess.check_output(['curl','-s','-o','/dev/null','-w',show,'--cacert',str(directory/'tls/fullchain.pem'),f'https://localhost:{args.port}{path}'],text=True)
        if code and seen!=code: raise SystemExit(f'{path}: {seen}, expected {code}')
        return seen
    releases=lambda: psql("SELECT string_agg(release_tag,',' ORDER BY release_tag) FROM source_releases")
    drivers=lambda: psql("SELECT md5(string_agg(e.external_id||t.id,'' ORDER BY t.id)) FROM historical_drivers t JOIN external_identities e ON e.id=t.external_identity_id WHERE t.id<=917")

    step('previous release checkout','git','worktree','add','--detach',previous,args.previous,cwd=ops.ROOT,umask=0o022)  # ops.py keeps new files private; images need readable sources
    storage=args.project+'-storage'
    try:
        step('initialize',sys.executable,ops.ROOT/'infra/ops.py','init',directory,'--project',args.project,'--port',args.port)
        release(args.previous);older('previous: build','build');older('previous: recovery key','keygen');older('previous: bootstrap','bootstrap')
        psql("INSERT INTO content_claims(subject_driver_id,statement) SELECT min(id),'Synthetic rehearsal text' FROM historical_drivers")
        first,addresses=fingerprint(),drivers();assert releases()=='v2026.17.0'

        # Object storage of the rehearsal: private S3 for backups and uploads, plain reading for photographs.
        step('object storage','docker','run','-d','--rm','--name',storage,'--network',args.project+'_egress','--network-alias','storage','--entrypoint','sh',STORAGE,'-c',
             'mkdir -p /srv/backups /srv/photos/atlas/media; echo rehearsal > /srv/photos/atlas/media/rehearsal.webp; '
             f'rclone serve http /srv/photos --addr :9001 & exec rclone serve s3 /srv --addr :9000 --auth-key {KEY},{SECRET}')
        step('object storage: photo network','docker','network','connect','--alias','storage',args.project+'_edge',storage)
        (directory/'secrets/rclone_config').write_text(f'[store]\ntype = s3\nprovider = Other\nforce_path_style = true\nendpoint = http://storage:9000\naccess_key_id = {KEY}\nsecret_access_key = {SECRET}\n')
        env.write_text(env.read_text().replace('OFFSITE_REMOTE=\n','OFFSITE_REMOTE=store:backups/atlas\n').replace('MEDIA_ORIGIN=\n','MEDIA_ORIGIN=http://storage:9001/atlas\n').replace('MEDIA_REMOTE=\n','MEDIA_REMOTE=store:photos/atlas\n'))

        release(candidate);current('candidate: build','build')
        refusal=current('candidate: deploy refuses new migrations','deploy',fails=True);assert '--allow-migrations' in refusal
        current('candidate: deploy','deploy','--allow-migrations');current('candidate: archive upgrade','upgrade-archive')
        assert releases()=='v2026.17.0,v2026.23.0' and drivers()==addresses
        page('/media/rehearsal.webp');page('/media/absent.webp','404');page('/uk/seasons/2026')
        assert page('/media/rehearsal.webp',None,'%header{cache-control}').startswith('public')
        current('candidate: restore check of the off-host copy','restore-check');assert not psql("SELECT count(*) FROM pg_database WHERE datname LIKE 'grid_restore_check%'").strip('0')
        current('candidate: new database passwords','rotate-passwords');page('/uk/drivers')

        current('rollback without the database is refused','rollback',fails=True)
        current('rollback: code and database','rollback','--with-database')
        assert 'RELEASE_SHA='+args.previous in env.read_text().splitlines()
        assert fingerprint()==first,'The previous database did not come back';assert releases()=='v2026.17.0'
        assert psql('SELECT count(*) FROM content_claims')=='1' and psql("SELECT count(*) FROM pg_database WHERE datname LIKE 'grid_replaced_%'")=='1'
        page('/uk');page('/en/drivers')

        release(candidate);current('forward again: deploy','deploy','--allow-migrations');current('forward again: archive upgrade','upgrade-archive')
        assert releases()=='v2026.17.0,v2026.23.0' and drivers()==addresses and psql('SELECT count(*) FROM content_claims')=='1';page('/uk/seasons/2026')
        receipt=dict(local_only=True,previous=args.previous,candidate=candidate,seconds=times,addresses_kept=True,editorial_row_kept=True,
            previous_database_identical_after_rollback=True,replaced_database_kept=True,offsite_restore_check=True,photo_storage_and_fallback=True,passwords_rotated=True)
        args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(receipt,indent=2)+'\n');print(json.dumps(receipt))
    finally:
        subprocess.run(['docker','stop',storage],capture_output=True)
        subprocess.run(['git','worktree','remove','--force',str(previous)],cwd=ops.ROOT,capture_output=True)


if __name__=='__main__': main()
