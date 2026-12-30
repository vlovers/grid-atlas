#!/usr/bin/env python3
"""Local production-container acceptance. Reads archive; tests only denied writes."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import ssl
import subprocess
import sys
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen
import ops


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--env',type=Path,required=True);parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args();deployment=ops.Deployment(args.env)
    if deployment.values['ATLAS_ENVIRONMENT']!='local': parser.error('This container rehearsal is local-only')
    origin=deployment.values['SITE_URL'];ca=deployment.directory/'tls/fullchain.pem';context=ssl.create_default_context(cafile=str(ca))
    def request(path,method='GET',headers=None):
        try:
            with urlopen(Request(origin+path,method=method,headers=headers or {}),context=context,timeout=60) as response:
                return response.status,dict(response.headers),response.read()
        except HTTPError as error: return error.code,dict(error.headers),error.read()
    for path in ('/api/ready','/en/sources','/uk/sources'):
        status,headers,body=request(path);assert status==200,(path,status)
        for name in ('Strict-Transport-Security','X-Content-Type-Options','X-Frame-Options','Content-Security-Policy','Referrer-Policy'):
            assert name.lower() in {h.lower() for h in headers},(path,name)
    assert request('/api/constructors',method='POST')[0]==405
    with ThreadPoolExecutor(max_workers=48) as pool:
        burst=list(pool.map(lambda i:request('/api/health',headers={'X-Forwarded-For':f'192.0.2.{i%250}'})[0],range(180)))
    assert 429 in burst and 200 in burst,'Rate limit absent or no successful requests'
    time.sleep(3)
    # Actual runtime role must read the archive, but cannot mutate data or inspect private editorial principals.
    script="""const {readFileSync}=require('node:fs');const {Client}=require('pg');
    (async()=>{const db=new Client({host:'postgres',database:'grid_atlas',user:'grid_reader',password:readFileSync('/run/secrets/runtime_password','utf8').trim()});await db.connect();
    const n=await db.query('select count(*)::int n from historical_constructors');if(n.rows[0].n!==187)throw Error('archive');
    const acl=await db.query("SELECT bool_and(NOT has_function_privilege(current_user,p.oid,'EXECUTE')) denied FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'circuit_editorial_%' AND p.proname<>'circuit_editorial_public_payload'");if(acl.rows[0].denied!==true)throw Error('private function ACL');
    for(const sql of ['DELETE FROM historical_constructors WHERE false','SELECT * FROM circuit_editorial_principals','CREATE TABLE public.unwanted_release_test(id int)']) {
      let denied=false;try{await db.query(sql)}catch(e){denied=['42501','25006'].includes(e.code)}if(!denied)throw Error('privilege boundary');}
    await db.end();console.log(JSON.stringify({runtimePrivileges:'read-only; private principals denied'}));})().catch(()=>process.exit(1));"""
    deployment.compose('run','--rm','--no-deps','--entrypoint','node','api','-e',script)
    raw=deployment.compose('ps','--format','json',capture_output=True,text=True).stdout.strip()
    containers=json.loads(raw) if raw.startswith('[') else [json.loads(line) for line in raw.splitlines()]
    for row in containers:
        if row['Service']=='postgres':
            bindings=json.loads(subprocess.check_output(['docker','inspect','--format','{{json .HostConfig.PortBindings}}',row['ID']],text=True))
            assert not any(bindings.values()),'Database has published ports'
    args.output.mkdir(parents=True,exist_ok=True)
    environment=dict(os.environ,SSL_CERT_FILE=str(ca))
    subprocess.run([sys.executable,str(ops.ROOT/'scripts/verify-encyclopedia-publication.py'),'--web',origin,'--api',origin,
        '--requests-per-second','6','--output',str(args.output/'encyclopedia.json')],env=environment,check=True)
    # Driver encyclopedia, search and statistics retain existing imported relationships.
    for path in ('/api/drivers?q=Senna','/api/constructors?q=Ferrari','/api/seasons/2024/standings/drivers','/api/drivers?limit=1'):
        status,_,body=request(path);assert status==200,(path,status)
        assert json.loads(body),path
    driver=json.loads(request('/api/drivers?limit=1')[2])['data'][0]
    for locale in ('en','uk'):
        status,_,body=request(f'/{locale}/drivers/{driver["id"]}');assert status==200 and b'<h1' in body
    stats=subprocess.check_output(['docker','stats','--no-stream','--format','{{json .}}'],text=True)
    resource=[json.loads(line) for line in stats.splitlines() if deployment.values['COMPOSE_PROJECT_NAME']+'-' in json.loads(line)['Name']]
    receipt=dict(local_only=True,publicly_deployed=0,sha=deployment.values['RELEASE_SHA'],origin=origin,
        security_headers=True,rate_limit_429=burst.count(429),spoofed_forwarding_did_not_bypass=True,
        runtime_privileges=True,private_database=True,driver_search_statistics=True,resources=resource)
    (args.output/'container-acceptance.json').write_text(json.dumps(receipt,indent=2)+'\n')
    print(json.dumps(receipt))


if __name__=='__main__': main()
