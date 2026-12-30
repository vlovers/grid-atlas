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
import time
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[1]
SECRETS=('admin_password','owner_password','runtime_password','backup_password','backup_identity','rclone_config','alert_webhook','heartbeat_url')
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
    for name in SECRETS:
        secret=directory/'secrets'/name
        if not secret.is_file() or secret.is_symlink() or secret.stat().st_mode&0o077: raise ValueError('Secret absent or permissions unsafe: '+name)
    if (directory/'secrets').stat().st_mode&0o077: raise ValueError('Secrets directory must be private')
    if values['ATLAS_ENVIRONMENT']=='production' and not values.get('OFFSITE_REMOTE'): raise ValueError('Production needs off-host backup configuration')
    if values.get('EDGE','direct') not in ('direct','cloudflare'): raise ValueError('EDGE must be direct or cloudflare')
    media=values.get('MEDIA_ORIGIN','')
    if media:
        address=urlsplit(media)
        if address.scheme!='https' and values['ATLAS_ENVIRONMENT']!='local': raise ValueError('MEDIA_ORIGIN must use HTTPS')
        if not re.fullmatch(r'https?://[a-zA-Z0-9.-]+(:[0-9]+)?(/[a-zA-Z0-9._-]+)*',media): raise ValueError('MEDIA_ORIGIN must be a plain address without a trailing slash')
    for key in ('OFFSITE_REMOTE','MEDIA_REMOTE'):
        if values.get(key) and not re.fullmatch(r'[a-z][a-z0-9_-]*:[a-zA-Z0-9][a-zA-Z0-9./_-]*',values[key]): raise ValueError(key+' must be remote:bucket/path')


def public_gate(values,authorized=None):
    """`authorized` names the release the owner accepted; a rollback returns to the one accepted before it."""
    if values.get('BIND_ADDRESS','127.0.0.1') in ('127.0.0.1','::1'): return
    if values.get('ALLOW_PUBLIC_DEPLOYMENT')!='PUBLISH_AFTER_REDESIGN_APPROVAL': raise ValueError('Public deployment is disabled')
    gate=json.loads((Path(values['DEPLOY_ROOT'])/'owner-release-gates.json').read_text())
    for key in ('owner_authorized','redesign_approved','issue_104_gates_passed','media_rights_verified','restore_drill_passed','monitoring_configured'):
        if gate.get(key) is not True: raise ValueError('Missing owner operational gate: '+key)
    if gate.get('release_sha')!=(authorized or values['RELEASE_SHA']): raise ValueError('Release authorization is for another commit')


class Deployment:
    def __init__(self,path):
        self.path=path.resolve(); self.values=config(self.path);validate(self.values)
        self.directory=Path(self.values['DEPLOY_ROOT'])
    def compose(self,*args,**kwargs):
        extra=ROOT/f"infra/compose.{self.values['ATLAS_ENVIRONMENT']}.yaml"
        files=['-f',str(ROOT/'infra/compose.yaml'),*(['-f',str(extra)] if extra.exists() else [])]
        return run(['docker','compose','--env-file',str(self.path),*files,*args],**kwargs)
    def tool(self,*args,service='tools',**kwargs):
        return self.compose('run','--rm','--no-deps',service,*args,**kwargs)
    def render(self):
        origin=urlsplit(self.values['SITE_URL'])
        text=(ROOT/'infra/nginx.conf.template').read_text().replace('@DOMAIN@',origin.hostname).replace('@ORIGIN@',self.values['SITE_URL'])
        staging=self.values['ATLAS_ENVIRONMENT']=='staging'
        text=text.replace('@STAGING_HEADER@',"add_header X-Robots-Tag 'noindex, nofollow' always;" if staging else '')
        text=text.replace('@STAGING_ROBOTS@',"location = /robots.txt { return 200 'User-agent: *\\nDisallow: /\\n'; }" if staging else '')
        http,server=self.edge();text=text.replace('@EDGE_HTTP@',http).replace('@EDGE_SERVER@',server).replace('@MEDIA@',self.media())
        (self.directory/'nginx.conf').write_text(text)
    def edge(self):
        if self.values.get('EDGE','direct')!='cloudflare': return '',''
        ranges=[str(ipaddress.ip_network(line)) for line in (ROOT/'infra/cloudflare-ips.txt').read_text().splitlines() if line and not line.startswith('#')]
        # Only Cloudflare may name the reader's address. Everybody else is refused, except this host itself (smoke test, Docker gateway).
        allowed=[*ranges,'127.0.0.0/8','172.16.0.0/12','192.168.0.0/16','10.0.0.0/8']
        return ('\n  '.join([*(f'set_real_ip_from {r};' for r in ranges),'real_ip_header CF-Connecting-IP;',
            'geo $realip_remote_addr $from_edge { default 0; '+' '.join(r+' 1;' for r in allowed)+' }']),'if ($from_edge = 0) { return 403; }')
    def media(self):
        origin=self.values.get('MEDIA_ORIGIN','')
        if not origin: return 'location /media/ { proxy_pass http://web; }'
        address=urlsplit(origin)
        # The page address of a photograph never changes. Storage answers first; the copy inside the release image is the fallback.
        return f"""resolver 127.0.0.11 valid=60s;
    location /media/ {{
      set $media_storage {address.scheme}://{address.netloc};
      rewrite ^ {address.path}$uri break;
      proxy_pass $media_storage;
      proxy_set_header Host {address.netloc};
      proxy_set_header Cookie '';
      proxy_ssl_server_name on;
      proxy_ssl_name {address.hostname};
      proxy_ssl_verify on;
      proxy_ssl_verify_depth 4;
      proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;
      proxy_hide_header Cache-Control;
      proxy_hide_header Set-Cookie;
      proxy_intercept_errors on;
      error_page 400 401 403 404 500 502 503 504 = @release_media;
    }}
    location @release_media {{ proxy_pass http://web$request_uri; }}"""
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
        # The name is pinned to this host: public DNS may still point elsewhere or at a CDN.
        origin=urlsplit(self.values['SITE_URL']);address=self.values.get('BIND_ADDRESS','127.0.0.1')
        if address in ('0.0.0.0','::'): address='127.0.0.1'
        for path in ('/api/ready','/en/sources','/uk/sources'):
            run(['curl','--fail','--silent','--show-error','--cacert',str(self.directory/'tls/fullchain.pem'),
                 '--resolve',f'{origin.hostname}:{origin.port or 443}:{address}',self.values['SITE_URL']+path],stdout=subprocess.DEVNULL)
    def activate(self):
        self.render()
        self.compose('up','-d','--no-build','--wait','--wait-timeout','240','api','web','backup','monitor')
        # Nginx upstream addresses must be resolved again after container recreation.
        self.compose('up','-d','--no-build','--force-recreate','--wait','--wait-timeout','90','proxy')
        self.smoke()
    def last_backup(self):
        return json.loads(self.compose('run','--rm','--no-deps','--entrypoint','cat','backup','/backups/last-success.json',capture_output=True,text=True).stdout)
    def backup(self):
        self.tool('backup',service='backup')
        return self.last_backup()
    def restore_check(self):
        """Prove that the newest backup can be restored: the off-host copy when there is one. Nothing that serves readers is touched."""
        name=self.last_backup()['file'];offsite=bool(self.values.get('OFFSITE_REMOTE'))
        if offsite: self.tool('fetch-offsite',name,service='backup')
        database='grid_restore_check_'+str(int(time.time()))
        self.tool('restore',('check-' if offsite else '')+name,database,service='admin')
        self.tool('finish-restore-check',database,service='admin')
        self.tool('record-restore-check','offsite' if offsite else 'local',service='backup')
    def media_sync(self):
        """Upload the photographs of this release. The registry is the only list: every file must be published there with this checksum."""
        folder=ROOT/'apps/web/public/media'
        assets=json.loads((ROOT/'apps/web/src/components/media/publication.json').read_text())['assets']
        listed={a['delivery']['local_path']:a['content_sha256'] for a in assets if a['status']=='verified' and a['delivery']['local_path']}
        sizes=json.loads((ROOT/'apps/web/src/components/media/renditions.json').read_text())['records'];source={a['id']:a['content_sha256'] for a in assets if a['status']=='verified'}
        for name,record in sizes.items():
            if source.get(name)!=record['source_sha256']: raise ValueError('Sizes exist for a photograph that is not published')
            listed.update({f['path']:f['sha256'] for f in record['files']})
        found={'/media/'+p.relative_to(folder).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in folder.rglob('*') if p.is_file()} if folder.exists() else {}
        if found!=listed: raise ValueError('Photographs on disk differ from the approved registry')
        if not found: return print('The registry holds no photographs yet; nothing to upload')
        self.compose('run','--rm','--no-deps','-v',str(folder)+':/media:ro','backup','media-upload')
    def set_secret(self,name,value):
        """The value arrives on standard input, never as an argument."""
        value=value.strip()
        if name!='rclone_config' and value and not re.fullmatch(r'https://[^\s]+',value): raise ValueError('An HTTPS address is expected')
        self.write_secret(name,value+('\n' if name=='rclone_config' else ''))
        # File secrets are mounted by inode: a running container sees the new value only after it is recreated.
        if self.state(): self.compose('up','-d','--no-build','--no-deps','--force-recreate','backup' if name=='rclone_config' else 'monitor')
    def write_secret(self,name,value):
        temporary=self.directory/'secrets'/(name+'.next');temporary.write_text(value);temporary.chmod(0o600);temporary.replace(self.directory/'secrets'/name)
    def rotate_passwords(self):
        """New passwords for the three service roles and the administrator, in one transaction."""
        roles=dict(owner_password='grid_owner',runtime_password='grid_reader',backup_password='grid_backup',admin_password='postgres')
        fresh={name:secrets.token_hex(32) for name in roles}
        statement='BEGIN;SET LOCAL log_statement=none;'+''.join(f"ALTER ROLE {roles[name]} PASSWORD '{value}';" for name,value in fresh.items())+'COMMIT;'
        pending=self.directory/'secrets/rotation.pending';pending.write_text(json.dumps(fresh));pending.chmod(0o600)
        self.compose('exec','-T','postgres','psql','-X','-q','-v','ON_ERROR_STOP=1','-U','postgres','-d','grid_atlas',input=statement,text=True)
        for name,value in fresh.items(): self.write_secret(name,value)
        pending.unlink()
        self.compose('up','-d','--no-build','--no-deps','--force-recreate','--wait','--wait-timeout','240','api','backup');self.activate()
    def export_secrets(self,recipient,output):
        """One encrypted file for the operator's offline vault. The key that opens it must not be stored on this host."""
        if not re.fullmatch('age1[a-z0-9]{20,}',recipient): raise ValueError('An age recipient is expected')
        if output.exists(): raise ValueError('The output file already exists')
        archive=subprocess.run(['tar','-cf','-','-C',str(self.directory),'secrets','config.env'],check=True,capture_output=True).stdout
        sealed=self.compose('run','--rm','-T','--no-deps','--entrypoint','age','tools','--recipient',recipient,input=archive,capture_output=True).stdout
        if not sealed.startswith(b'age-encryption.org/'): raise ValueError('Encryption failed')
        output.write_bytes(sealed)
    def upgrade_archive(self):
        """Backup first, then one transaction. A failure leaves the old archive serving; success is checked against the source."""
        if not self.state(): raise ValueError('Bootstrap first')
        print('Backup before the archive upgrade: '+self.backup()['file'],flush=True)
        self.tool('import');self.smoke()
    def promote(self,database):
        """Serve a verified grid_restore_* database. The replaced one is renamed, never dropped."""
        services=('proxy','web','api','backup','monitor')
        self.compose('stop',*services)
        try: self.tool('promote',database,service='admin')
        finally: self.activate()
    def rollback(self,with_database=False):
        state=self.state();previous=state.get('previous')
        if not previous: raise ValueError('No recorded previous release')
        if previous['schema']!=state['current']['schema'] and not with_database: raise ValueError('Schema changed: use rollback --with-database, which returns the backup taken before that deployment')
        if with_database and not state.get('backup'): raise ValueError('No backup is recorded for this deployment')
        for name,image_id in previous['images'].items():
            actual=subprocess.check_output(['docker','image','inspect','--format','{{.Id}}',f"{self.values['IMAGE_PREFIX']}/{name}:{previous['sha']}"],text=True).strip()
            if actual!=image_id: raise ValueError('Previous image identity changed')
        if with_database:
            # Tools of the current release restore the copy; the site keeps answering until the copy is complete.
            database='grid_restore_rollback_'+str(int(time.time()))
            self.tool('restore',state['backup'],database,service='admin')
            self.compose('stop','proxy','web','api','backup','monitor')
            self.tool('promote',database,service='admin')
        self.values['RELEASE_SHA']=previous['sha'];public_gate(self.values,authorized=state['current']['sha']);self.write_values()
        self.activate();self.persist(dict(current=previous,previous=state['current']))


def initialize(args):
    directory=args.directory.resolve();public=args.environment!='local'
    if public and not re.fullmatch(r'https://[a-z0-9.-]+',args.site or ''): raise ValueError('--site https://name is required for staging and production')
    if args.environment=='production' and not args.offsite: raise ValueError('--offsite remote:bucket is required for production')
    if directory.exists(): raise ValueError('Initialization never overwrites an existing directory')
    directory.mkdir(mode=0o700,parents=True)
    for name in ('secrets','tls','acme'): (directory/name).mkdir(mode=0o700)
    for name in ('admin_password','owner_password','runtime_password','backup_password'):
        (directory/'secrets'/name).write_text(secrets.token_hex(32))
    for name in ('backup_identity','rclone_config','alert_webhook','heartbeat_url'): (directory/'secrets'/name).write_text('')
    sha=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    values=dict(DEPLOY_ROOT=str(directory),COMPOSE_PROJECT_NAME=args.project,ATLAS_ENVIRONMENT=args.environment,
        SITE_URL=args.site if public else f'https://localhost:{args.port}',HTTP_PORT='80' if public else str(args.port-1),HTTPS_PORT='443' if public else str(args.port),BIND_ADDRESS='127.0.0.1',
        DEPLOY_UID=str(os.getuid()),DEPLOY_GID=str(os.getgid()),IMAGE_PREFIX=args.images,RELEASE_SHA=sha,
        AGE_RECIPIENT='age1pending-key-generation',OFFSITE_REMOTE=args.offsite,MEDIA_ORIGIN='',MEDIA_REMOTE='',EDGE='direct',CIRCUIT_EDITORIAL_READ_ENABLED='0',CIRCUIT_EDITORIAL_UI_ENABLED='0')
    path=directory/'config.env';path.write_text(''.join(k+'='+v+'\n' for k,v in values.items()))
    run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','30','-subj','/CN='+(urlsplit(values['SITE_URL']).hostname),
         '-addext','subjectAltName=DNS:'+urlsplit(values['SITE_URL']).hostname+',IP:127.0.0.1','-keyout',str(directory/'tls/privkey.pem'),'-out',str(directory/'tls/fullchain.pem')],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    Deployment(path).render()
    print(path)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env',type=Path)
    commands=parser.add_subparsers(dest='command',required=True)
    init=commands.add_parser('init');init.add_argument('directory',type=Path);init.add_argument('--project',default='grid-atlas-local');init.add_argument('--port',type=int,default=8443)
    init.add_argument('--environment',choices=('local','staging','production'),default='local');init.add_argument('--site');init.add_argument('--offsite',default='',help='rclone remote:bucket for encrypted backups, required for production');init.add_argument('--images',default='grid-atlas')
    for name in ('validate','build','bootstrap','deploy','rollback','status','backup','keygen','upgrade-archive','restore-check','media-sync','rotate-passwords','activate'): commands.add_parser(name)
    restore=commands.add_parser('restore');restore.add_argument('file');restore.add_argument('database')
    promote=commands.add_parser('promote-restore');promote.add_argument('database')
    commands.choices['rollback'].add_argument('--with-database',action='store_true')
    secret=commands.add_parser('set-secret');secret.add_argument('name',choices=('rclone_config','alert_webhook','heartbeat_url'))
    export=commands.add_parser('export-secrets');export.add_argument('--recipient',required=True);export.add_argument('--output',type=Path,required=True)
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
            saved=deployment.backup()['file'];print('Backup before this deployment: '+saved,flush=True)
            deployment.tool('migrate')
            deployment.persist(dict(current=candidate,previous=state['current'],backup=saved))
            try: deployment.activate()
            except Exception:
                # Automatic rollback is only safe when the schema is identical.
                if candidate['schema']==state['current']['schema']: deployment.rollback()
                else: print('The schema changed. To return: rollback --with-database',file=sys.stderr)
                raise
        elif command=='rollback': deployment.rollback(args.with_database)
        elif command=='status': deployment.compose('ps');deployment.tool('status')
        elif command=='backup': print(json.dumps(deployment.backup()))
        elif command=='activate':
            public_gate(deployment.values)
            if deployment.state().get('current',{}).get('sha')!=deployment.values['RELEASE_SHA']: raise ValueError('Only the deployed release can be activated')
            deployment.activate()
        elif command=='restore-check': deployment.restore_check()
        elif command=='media-sync': deployment.media_sync()
        elif command=='set-secret': deployment.set_secret(args.name,sys.stdin.read())
        elif command=='rotate-passwords': deployment.rotate_passwords()
        elif command=='export-secrets': deployment.export_secrets(args.recipient,args.output)
        elif command=='upgrade-archive': public_gate(deployment.values);deployment.upgrade_archive()
        elif command=='promote-restore': public_gate(deployment.values);deployment.promote(args.database)
        elif command=='restore': deployment.tool('restore',args.file,args.database,service='admin')


if __name__=='__main__':
    try: main()
    except (ValueError,OSError,subprocess.CalledProcessError) as error:
        print('Operation failed: '+(str(error) if isinstance(error,ValueError) else type(error).__name__),file=sys.stderr)
        sys.exit(1)
