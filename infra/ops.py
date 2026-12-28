#!/usr/bin/env python3
"""Explicit, single-host Compose release operations. Never provisions a host."""
import argparse
import contextlib
import fcntl
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[1]
os.umask(0o077)


def run(args, **kwargs):
    kwargs.setdefault('check',True)
    return subprocess.run(args,**kwargs)


def config(path):
    values={}
    for line in path.read_text().splitlines():
        if not line or line.startswith('#'): continue
        key,sep,value=line.partition('=')
        if not sep or not re.fullmatch('[A-Z_]+',key) or '\n' in value or '$' in value or '\r' in value:
            raise ValueError('Invalid configuration line')
        values[key]=value
    return values


def validate(values):
    for key in ('DEPLOY_ROOT','COMPOSE_PROJECT_NAME','RELEASE_SHA','IMAGE_PREFIX','DEPLOY_UID','DEPLOY_GID','SITE_URL','ATLAS_ENVIRONMENT','AGE_RECIPIENT'):
        if not values.get(key): raise ValueError('Missing '+key)
    if not re.fullmatch('[0-9a-f]{40}',values['RELEASE_SHA']): raise ValueError('Release must be a full commit SHA')
    if not re.fullmatch('[a-z][a-z0-9-]{2,48}',values['COMPOSE_PROJECT_NAME']): raise ValueError('Invalid project name')
    if not re.fullmatch('[a-z0-9./_-]+',values['IMAGE_PREFIX']): raise ValueError('Invalid image prefix')
    if any(not values[k].isdigit() or int(values[k])<1 for k in ('DEPLOY_UID','DEPLOY_GID')): raise ValueError('Runtime UID/GID must be non-root')
    origin=urlsplit(values['SITE_URL'])
    if origin.scheme!='https' or not origin.hostname or origin.username or origin.password or origin.path or origin.query or origin.fragment:
        raise ValueError('SITE_URL must be an explicit HTTPS origin without a trailing slash')
    if not re.fullmatch('[a-zA-Z0-9.-]+',origin.hostname): raise ValueError('Invalid origin hostname')
    if values['ATLAS_ENVIRONMENT'] not in ('local','staging','production'): raise ValueError('Invalid environment')
    ipaddress.ip_address(values.get('BIND_ADDRESS','127.0.0.1'))
    for flag in ('CIRCUIT_EDITORIAL_READ_ENABLED','CIRCUIT_EDITORIAL_UI_ENABLED'):
        if values.get(flag,'0') not in ('0','1'): raise ValueError('Invalid editorial feature flag')
    for key in ('HTTP_PORT','HTTPS_PORT'):
        if not values.get(key,'').isdigit() or not 1<=int(values[key])<=65535: raise ValueError('Invalid port')
    if origin.port and origin.port!=int(values['HTTPS_PORT']): raise ValueError('Origin port must match TLS port')
    if not origin.port and int(values['HTTPS_PORT'])!=443: raise ValueError('HTTPS origin without port requires port 443')
    if not values['AGE_RECIPIENT'].startswith('age1'): raise ValueError('Age backup recipient required')
    directory=Path(values['DEPLOY_ROOT'])
    if not directory.is_absolute() or any(c in str(directory) for c in '\n\r$'): raise ValueError('Absolute deployment directory required')
    # Compose file secrets are protected host files, not an encrypted secret store.
    for name in ('admin_password','owner_password','runtime_password','backup_password','backup_identity','rclone_config','alert_webhook'):
        secret=directory/'secrets'/name
        if not secret.is_file() or secret.is_symlink() or secret.stat().st_mode&0o077: raise ValueError('Secret absent or permissions unsafe: '+name)
    if (directory/'secrets').stat().st_mode&0o077: raise ValueError('Secrets directory must be private')
    if values['ATLAS_ENVIRONMENT']=='production' and not values.get('OFFSITE_REMOTE'): raise ValueError('Production needs off-host backup configuration')


def public_gate(values):
    if values.get('BIND_ADDRESS','127.0.0.1') in ('127.0.0.1','::1'): return
    if values.get('ALLOW_PUBLIC_DEPLOYMENT')!='PUBLISH_AFTER_REDESIGN_APPROVAL': raise ValueError('Public deployment is disabled')
    gate=json.loads((Path(values['DEPLOY_ROOT'])/'owner-release-gates.json').read_text())
    for key in ('owner_authorized','redesign_approved','issue_104_gates_passed','media_rights_verified','restore_drill_passed','monitoring_configured'):
        if gate.get(key) is not True: raise ValueError('Missing owner operational gate: '+key)
    if gate.get('release_sha')!=values['RELEASE_SHA']: raise ValueError('Release authorization is for another commit')


class Deployment:
    def __init__(self,path):
        self.path=path.resolve(); self.values=config(self.path);validate(self.values)
        self.directory=Path(self.values['DEPLOY_ROOT'])
    def compose(self,*args,**kwargs):
        return run(['docker','compose','--env-file',str(self.path),'-f',str(ROOT/'infra/compose.yaml'),*args],**kwargs)
    def tool(self,*args,service='tools',**kwargs):
        return self.compose('run','--rm','--no-deps',service,*args,**kwargs)
    def render(self):
        origin=urlsplit(self.values['SITE_URL'])
        text=(ROOT/'infra/nginx.conf.template').read_text().replace('@DOMAIN@',origin.hostname).replace('@ORIGIN@',self.values['SITE_URL'])
        staging=self.values['ATLAS_ENVIRONMENT']=='staging'
        text=text.replace('@STAGING_HEADER@',"add_header X-Robots-Tag 'noindex, nofollow' always;" if staging else '')
        text=text.replace('@STAGING_ROBOTS@',"location = /robots.txt { return 200 'User-agent: *\\nDisallow: /\\n'; }" if staging else '')
        (self.directory/'nginx.conf').write_text(text)
    def state(self):
        path=self.directory/'release-state.json'
        return json.loads(path.read_text()) if path.exists() else {}
    def schema(self):
        return hashlib.sha256(b''.join(p.name.encode()+p.read_bytes() for p in sorted((ROOT/'packages/database/migrations').glob('*.sql')))).hexdigest()
    def receipt(self):
        ids={}
        for name in ('api','web','tools','postgres'):
            image=json.loads(subprocess.check_output(['docker','image','inspect',f"{self.values['IMAGE_PREFIX']}/{name}:{self.values['RELEASE_SHA']}"],text=True))[0]
            if image['Config'].get('Labels',{}).get('org.opencontainers.image.revision')!=self.values['RELEASE_SHA']:
                raise ValueError('Candidate image provenance mismatch: '+name)
            ids[name]=image['Id']
        return dict(sha=self.values['RELEASE_SHA'],schema=self.schema(),images=ids,uid=self.values['DEPLOY_UID'],gid=self.values['DEPLOY_GID'])
    def persist(self,state):
        temporary=self.directory/'release-state.partial';temporary.write_text(json.dumps(state,indent=2)+'\n');temporary.replace(self.directory/'release-state.json')
    def write_values(self):
        self.path.write_text(''.join(k+'='+v+'\n' for k,v in self.values.items()))
    def boot(self):
        self.compose('up','-d','--no-build','--wait','--wait-timeout','180','postgres')
    def smoke(self):
        # Run through the real HTTPS proxy, not a substituted service or fixture.
        run(['curl','--fail','--silent','--show-error','--cacert',str(self.directory/'tls/fullchain.pem'),self.values['SITE_URL']+'/api/ready'],stdout=subprocess.DEVNULL)
        for locale in ('en','uk'):
            run(['curl','--fail','--silent','--show-error','--cacert',str(self.directory/'tls/fullchain.pem'),self.values['SITE_URL']+'/'+locale+'/sources'],stdout=subprocess.DEVNULL)
    def activate(self):
        self.render()
        self.compose('up','-d','--no-build','--wait','--wait-timeout','240','api','web','backup','monitor')
        # Nginx upstream addresses must be resolved again after container recreation.
        self.compose('up','-d','--no-build','--force-recreate','--wait','--wait-timeout','90','proxy')
        self.smoke()
    def upgrade_archive(self):
        """Backup first, then one transaction. A failure leaves the old archive serving; success is checked against the source."""
        if not self.state(): raise ValueError('Bootstrap first')
        self.tool('backup',service='backup')
        saved=json.loads(self.compose('run','--rm','--no-deps','--entrypoint','cat','backup','/backups/last-success.json',capture_output=True,text=True).stdout)
        print('Backup before the archive upgrade: '+saved['file'],flush=True)
        self.tool('import');self.smoke()
    def promote(self,database):
        """Serve a verified grid_restore_* database. The replaced one is renamed, never dropped."""
        services=('proxy','web','api','backup','monitor')
        self.compose('stop',*services)
        try: self.tool('promote',database,service='admin')
        finally: self.activate()
    def rollback(self):
        state=self.state();previous=state.get('previous')
        if not previous: raise ValueError('No recorded previous release')
        if previous['schema']!=state['current']['schema']: raise ValueError('Schema changed: explicit recovery/compatibility review required')
        for name,image_id in previous['images'].items():
            actual=subprocess.check_output(['docker','image','inspect','--format','{{.Id}}',f"{self.values['IMAGE_PREFIX']}/{name}:{previous['sha']}"],text=True).strip()
            if actual!=image_id: raise ValueError('Previous image identity changed')
        self.values['RELEASE_SHA']=previous['sha'];public_gate(self.values);self.write_values()
        self.activate();self.persist(dict(current=previous,previous=state['current']))


def initialize(args):
    directory=args.directory.resolve()
    if directory.exists(): raise ValueError('Initialization never overwrites an existing directory')
    directory.mkdir(mode=0o700,parents=True)
    for name in ('secrets','tls','acme'): (directory/name).mkdir(mode=0o700)
    for name in ('admin_password','owner_password','runtime_password','backup_password'):
        (directory/'secrets'/name).write_text(secrets.token_hex(32))
    for name in ('backup_identity','rclone_config','alert_webhook'): (directory/'secrets'/name).write_text('')
    sha=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    values=dict(DEPLOY_ROOT=str(directory),COMPOSE_PROJECT_NAME=args.project,ATLAS_ENVIRONMENT='local',
        SITE_URL=f'https://localhost:{args.port}',HTTP_PORT=str(args.port-1),HTTPS_PORT=str(args.port),BIND_ADDRESS='127.0.0.1',
        DEPLOY_UID=str(os.getuid()),DEPLOY_GID=str(os.getgid()),IMAGE_PREFIX='grid-atlas',RELEASE_SHA=sha,
        AGE_RECIPIENT='age1pending-key-generation',OFFSITE_REMOTE='',CIRCUIT_EDITORIAL_READ_ENABLED='0',CIRCUIT_EDITORIAL_UI_ENABLED='0')
    path=directory/'config.env';path.write_text(''.join(k+'='+v+'\n' for k,v in values.items()))
    run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','30','-subj','/CN=localhost',
         '-addext','subjectAltName=DNS:localhost,IP:127.0.0.1','-keyout',str(directory/'tls/privkey.pem'),'-out',str(directory/'tls/fullchain.pem')],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    Deployment(path).render()
    print(path)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env',type=Path)
    commands=parser.add_subparsers(dest='command',required=True)
    init=commands.add_parser('init');init.add_argument('directory',type=Path);init.add_argument('--project',default='grid-atlas-local');init.add_argument('--port',type=int,default=8443)
    for name in ('validate','build','bootstrap','deploy','rollback','status','backup','keygen','upgrade-archive'): commands.add_parser(name)
    restore=commands.add_parser('restore');restore.add_argument('file');restore.add_argument('database')
    promote=commands.add_parser('promote-restore');promote.add_argument('database')
    deploy=commands.choices['deploy'];deploy.add_argument('--allow-migrations',action='store_true')
    args=parser.parse_args()
    if args.command=='init': return initialize(args)
    if not args.env: parser.error('--env is required')
    deployment=Deployment(args.env)
    with (deployment.directory/'operation.lock').open('w') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        command=args.command
        if command=='validate': deployment.compose('config','--quiet')
        elif command=='build': deployment.compose('--profile','maintenance','build','api','web','tools','postgres')
        elif command=='keygen':
            identity=deployment.directory/'secrets/backup_identity'
            if identity.stat().st_size: raise ValueError('Recovery identity already exists')
            result=deployment.compose('run','--rm','--no-deps','--entrypoint','age-keygen','tools',capture_output=True,text=True)
            identity.write_text(result.stdout)
            public=re.search(r'public key: (age1\w+)',result.stdout,re.I)
            if not public: raise ValueError('Key generation failed')
            deployment.values['AGE_RECIPIENT']=public[1];deployment.write_values()
        elif command=='bootstrap':
            public_gate(deployment.values)
            if deployment.state(): raise ValueError('Already bootstrapped; use deploy')
            if not (deployment.directory/'secrets/backup_identity').stat().st_size: raise ValueError('Generate and preserve recovery identity first')
            candidate=deployment.receipt()
            deployment.compose('run','--rm','--no-deps','init-volumes')
            deployment.boot();deployment.tool('import');deployment.activate()
            deployment.persist(dict(current=candidate))
        elif command=='deploy':
            public_gate(deployment.values);state=deployment.state()
            if not state: raise ValueError('Bootstrap first')
            if any(state['current'].get(k,deployment.values[env])!=deployment.values[env] for k,env in (('uid','DEPLOY_UID'),('gid','DEPLOY_GID'))):
                raise ValueError('Runtime UID/GID change needs a separate storage ownership procedure')
            if state['current']['sha']==deployment.values['RELEASE_SHA']: raise ValueError('Release already active')
            if state['current']['schema']!=deployment.schema() and not args.allow_migrations: raise ValueError('Schema changed: rehearse restore/backward compatibility, then --allow-migrations')
            candidate=deployment.receipt()
            deployment.tool('backup',service='backup')
            deployment.tool('migrate')
            deployment.persist(dict(current=candidate,previous=state['current']))
            try: deployment.activate()
            except Exception:
                # Automatic rollback is only safe when the schema is identical.
                if candidate['schema']==state['current']['schema']: deployment.rollback()
                raise
        elif command=='rollback': public_gate(deployment.values);deployment.rollback()
        elif command=='status': deployment.compose('ps');deployment.tool('status')
        elif command=='backup': deployment.tool('backup',service='backup')
        elif command=='upgrade-archive': public_gate(deployment.values);deployment.upgrade_archive()
        elif command=='promote-restore': public_gate(deployment.values);deployment.promote(args.database)
        elif command=='restore': deployment.tool('restore',args.file,args.database,service='admin')


if __name__=='__main__':
    try: main()
    except (ValueError,OSError,subprocess.CalledProcessError) as error:
        print('Operation failed: '+(str(error) if isinstance(error,ValueError) else type(error).__name__),file=sys.stderr)
        sys.exit(1)
