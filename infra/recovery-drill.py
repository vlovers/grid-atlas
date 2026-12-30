#!/usr/bin/env python3
"""Exercise persistence and isolated encrypted restore on a local disposable stack."""
import argparse
import json
from pathlib import Path
import time
import ops


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--env',type=Path,required=True);parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args();deployment=ops.Deployment(args.env)
    if deployment.values['ATLAS_ENVIRONMENT']!='local': parser.error('Destructive container recreation is restricted to local rehearsal')
    def fingerprint(database='grid_atlas'):
        output=deployment.compose('run','--rm','--no-deps','-e','PGDATABASE='+database,'tools','fingerprint',capture_output=True,text=True).stdout
        return json.loads(output.splitlines()[-1])
    before=fingerprint()
    deployment.compose('up','-d','--no-build','--force-recreate','--wait','--wait-timeout','120','postgres')
    after=fingerprint();assert before==after,'Data changed after database container recreation'
    deployment.tool('backup',service='backup')
    state=json.loads(deployment.compose('run','--rm','--no-deps','--entrypoint','cat','backup','/backups/last-success.json',capture_output=True,text=True).stdout)
    target='grid_restore_'+str(int(time.time()))
    deployment.tool('restore',state['file'],target,service='admin')
    restored=fingerprint(target);assert restored==before,'Restored database differs'
    repeated=deployment.compose('run','--rm','--no-deps','admin','restore',state['file'],target,capture_output=True,text=True,check=False)
    assert repeated.returncode!=0,'Restore overwrote an existing database'
    # Reapply existing migrations/imports: checksums and row fingerprints must remain identical.
    deployment.tool('import')
    assert fingerprint()==before,'Repeated import changed the archive'
    # The restored copy takes over; the replaced database stays under another name.
    deployment.promote(target)
    assert fingerprint()==before,'Promoted database differs'
    deployment.smoke()
    receipt=dict(local_only=True,container_recreation_persisted=True,encrypted_restore_identical=True,overwrite_refused=True,
        repeat_import_idempotent=True,restored_copy_promoted=True,backup_sha256=state['sha256'],backup_bytes=state['bytes'],restored_database=target,fingerprints=before)
    args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(receipt,indent=2)+'\n');print(json.dumps(receipt))


if __name__=='__main__': main()
