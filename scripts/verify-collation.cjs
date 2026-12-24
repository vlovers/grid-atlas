#!/usr/bin/env node
// Read-only comparison of two separately restored disposable archive databases.
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const { writeFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const req = createRequire(resolve('apps/api/package.json'));
const { Pool } = req('pg');
const { HistoricalController } = req('./dist/historical.controller');
assert.ok(process.env.DATABASE_URL && process.env.COLLATION_DATABASE_URL, 'Set both disposable database URLs');
const pools=[new Pool({connectionString:process.env.DATABASE_URL}),new Pool({connectionString:process.env.COLLATION_DATABASE_URL})];
(async()=>{
 const controllers=pools.map(pool=>new HistoricalController(pool));
 const locales=[];
 for(const pool of pools)locales.push((await pool.query('SELECT datcollate FROM pg_database WHERE datname=current_database()')).rows[0].datcollate);
 assert.notEqual(locales[0],locales[1],'Must test genuinely different database collations');
 let cases=0;
 for(const kind of ['drivers','constructors','circuits']) {
  for(const q of [undefined,'a','Jim Clark','Clark Jim','Räikkönen','Льюїс Гамільтон','Шарль Леклер','%','_']) {
   const a=await controllers[0][kind]('100','0',q),b=await controllers[1][kind]('100','0',q);
   assert.deepEqual(a,b,kind+':'+q);cases++;
  }
 }
 for(const q of ['1950','Ferrari','Монако','Schumahcer','П’єр Гаслі']) {
  assert.deepEqual(await controllers[0].search(q,'100','0'),await controllers[1].search(q,'100','0'),q);cases++;
 }
 const report={collations:locales,cases,failures:0};
 if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>Promise.all(pools.map(pool=>pool.end())));
