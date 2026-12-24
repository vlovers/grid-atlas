#!/usr/bin/env python3
"""Read-only preservation receipt for a disposable candidate database and pinned content snapshot."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

TABLES = {
 'historical_drivers': 'id,external_identity_id,display_name',
 'historical_constructors': 'id,external_identity_id,display_name',
 'historical_circuits': 'id,external_identity_id,display_name',
 'historical_entrants': 'id,external_identity_id,display_name',
 'historical_races': 'id,external_identity_id,season_year,round,circuit_id',
 'historical_race_results': 'id,race_id,driver_id,constructor_id,position_display_order',
 'external_identities': '*', 'source_releases': '*', 'source_observations': '*',
}
def sql(query):
 return subprocess.check_output(['psql',os.environ['DATABASE_URL'],'-X','-A','-t','-v','ON_ERROR_STOP=1','-c',query],text=True).strip()
def protected(snapshot):
 rows=subprocess.check_output(['git','ls-tree','-r','-z',snapshot,'--','docs/editorial','apps/web/src/components/editorial'])
 result={}
 for row in rows.split(b'\0'):
  if not row: continue
  meta,path=row.split(b'\t',1);path=path.decode()
  if Path(path).suffix not in ('.json','.jsonl','.csv','.md'):continue
  expected=meta.split()[2].decode();data=Path(path).read_bytes()
  actual=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
  if actual!=expected:raise RuntimeError('Protected snapshot changed: '+path)
  result[path]=expected
 return result

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--content-snapshot',required=True);p.add_argument('--capture');p.add_argument('--verify');p.add_argument('--output',required=True);a=p.parse_args()
 if bool(a.capture)==bool(a.verify):p.error('Use exactly one of --capture / --verify')
 files=protected(a.content_snapshot)
 dossiers=list(Path('apps/web/src/components/editorial/circuit-dossiers').glob('*.json'))
 ids=[json.loads(f.read_text())['circuit_id'] for f in dossiers]
 if len(ids)!=78 or len(set(ids))!=78:raise RuntimeError('Expected 78 unique dossier identities')
 before=json.loads(Path(a.verify).read_text()) if a.verify else None
 state={'content_snapshot':a.content_snapshot,'protected_files':files,'dossiers':sorted(ids),'database':{}}
 editorial=sql("SELECT tablename FROM pg_tables WHERE schemaname=current_schema() AND (tablename LIKE 'content_%' OR tablename LIKE 'circuit_editorial_%') ORDER BY tablename").splitlines()
 for table,columns in {**TABLES,**{t:'*' for t in editorial}}.items():
  if not re.fullmatch('[a-z_]+',table):raise RuntimeError('Unsafe table identifier')
  if table in TABLES:
   ceiling=before['database'][table]['max_id'] if before else int(sql(f'SELECT coalesce(max(id),0) FROM {table}'))
   where=f' WHERE id<={ceiling}'
  else:ceiling=None;where=''
  value=json.loads(sql(f"SELECT json_build_array(count(*),md5(coalesce(string_agg(row_to_json(t)::text,'' ORDER BY row_to_json(t)::text),''))) FROM (SELECT {columns} FROM {table}{where}) t"))
  state['database'][table]={'max_id':ceiling,'rows':value[0],'digest':value[1]}
 if before:
  if state!=before:raise RuntimeError('Snapshot/database preservation mismatch')
 if a.capture:Path(a.capture).write_text(json.dumps(state,indent=2)+'\n')
 report={'content_snapshot':a.content_snapshot,'protected_files':len(files),'protected_tree_sha256':hashlib.sha256(json.dumps(files,sort_keys=True).encode()).hexdigest(),'dossiers':len(ids),'database':state['database'],'preserved':bool(before)}
 Path(a.output).write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({k:v for k,v in report.items() if k!='database'}))
if __name__=='__main__':main()
