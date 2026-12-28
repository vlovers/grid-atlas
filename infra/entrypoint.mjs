import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const log=(event,fields={})=>process.stdout.write(JSON.stringify({time:new Date().toISOString(),event,...fields})+'\n');
const mode=process.argv[2];
try {
  if (!['api','web'].includes(mode)) throw Error('invalid service');
  if (!['local','staging','production'].includes(process.env.ATLAS_ENVIRONMENT)) throw Error('ATLAS_ENVIRONMENT is required');
  if (process.env.NODE_ENV!=='production') throw Error('NODE_ENV must be production');
  const origin=new URL(process.env.SITE_URL);
  if (origin.protocol!=='https:' || origin.username || origin.password || origin.pathname!=='/' || origin.search || origin.hash) throw Error('SITE_URL must be a credential-free HTTPS origin');
  if (mode==='api') {
    if (process.env.DATABASE_URL) throw Error('use the mounted runtime password, not DATABASE_URL');
    const password=readFileSync(process.env.DATABASE_PASSWORD_FILE,'utf8').trim();
    if (password.length<32) throw Error('runtime database password is too short');
    if (!/^[a-z][a-z0-9_]+$/.test(process.env.PGDATABASE)) throw Error('invalid database name');
    process.env.DATABASE_URL=`postgresql://grid_reader:${encodeURIComponent(password)}@postgres:5432/${process.env.PGDATABASE}`;
  } else {
    const api=new URL(process.env.API_BASE_URL);
    if (!['http:','https:'].includes(api.protocol) || api.username || api.password || api.pathname!=='/' || api.search || api.hash) throw Error('explicit API_BASE_URL origin required');
  }
} catch (error) {
  // Error messages never include user-supplied values or secret contents.
  log('configuration_rejected',{service:mode,reason:error instanceof TypeError?'missing or invalid origin':error.message});
  process.exit(1);
}
const args=mode==='api'?['dist/main.js']:['apps/web/server.js'];
const child=spawn(process.execPath,args,{env:process.env,stdio:['ignore','pipe','pipe']});
for (const [stream,level] of [[child.stdout,'info'],[child.stderr,'error']]) {
  let pending='';
  const emit=line=>{const safe=line.replace(/postgres(?:ql)?:\/\/[^\s]+/gi,'[redacted database URL]');try{const parsed=JSON.parse(safe);log('application_log',{service:mode,level,record:parsed});}catch{log('application_log',{service:mode,level,message:safe.slice(0,4000)});}};
  stream.on('data',data=>{pending+=data.toString();let i;while((i=pending.indexOf('\n'))>=0){emit(pending.slice(0,i));pending=pending.slice(i+1);}if(pending.length>8000){emit(pending);pending='';}});
  stream.on('end',()=>{if(pending)emit(pending);});
}
child.on('error',()=>{log('service_start_failed',{service:mode});process.exitCode=1;});
for(const signal of ['SIGTERM','SIGINT']) process.on(signal,()=>{log('service_draining',{service:mode});child.kill(signal);setTimeout(()=>child.kill('SIGKILL'),25000).unref();});
child.on('exit',(code,signal)=>{log('service_stopped',{service:mode,code,signal});process.exitCode=code??(signal==='SIGTERM'||signal==='SIGINT'?0:1);});
