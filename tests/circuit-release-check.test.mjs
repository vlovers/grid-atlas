import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('release preflight fails without the source snapshots needed to establish eligibility',()=>{
  const directory=mkdtempSync(join(tmpdir(),'grid-atlas-missing-sources-'));
  try {
    const result=spawnSync(process.execPath,['scripts/circuit-release-gate.mjs','--check'],{
      encoding:'utf8',env:{...process.env,GRID_ATLAS_SOURCE_SNAPSHOTS:directory},
    });
    assert.equal(result.error,undefined);
    assert.equal(result.status,1,result.stderr);
    const status=JSON.parse(result.stdout);
    assert.equal(status.circuits,78);
    assert.ok(status.blocked>0);
    assert.ok(status.eligible<78);
  } finally { rmSync(directory,{recursive:true}); }
});
