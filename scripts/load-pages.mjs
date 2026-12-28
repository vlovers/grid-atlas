// Load test of a running production build: node scripts/load-pages.mjs <base url> [--visitors 20] [--seconds 20] [--identity] [--pages /uk,/en] [--json]
// A visitor opens a page, then loads its scripts, styles and fonts over at most six connections, as a browser does, and goes on to the next page.
// Any response that does not finish within the deadline is counted as stuck; the exit code is 1 when something is stuck or fails.
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';

const args = process.argv.slice(2), option = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1]; };
const base = new URL(args[0]), visitors = Number(option('visitors', 20)), seconds = Number(option('seconds', 20)), deadline = Number(option('deadline', 15)) * 1000;
if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname) && !args.includes('--i-own-this-host')) throw new Error('This tool is for a local or owned host only');
const pages = option('pages', '/uk,/en,/uk/seasons,/uk/seasons/1988,/en/races,/uk/drivers,/en/constructors,/uk/circuits,/uk/stories,/en/atlas,/uk/time-machine,/uk/lineage,/en/sources').split(',');
const encoding = args.includes('--identity') ? 'identity' : 'gzip', client = base.protocol === 'https:' ? https : http, seen = { page: [], asset: [] }, wrong = new Map();
let bytes = 0;

function load(path, agent, kind, onText) {
  return new Promise(resolve => {
    const from = performance.now(), chunks = [];
    const done = problem => { clearTimeout(timer); if (problem) wrong.set(`${problem} ${kind}`, (wrong.get(`${problem} ${kind}`) ?? 0) + 1); else seen[kind].push(performance.now() - from); resolve(problem ? '' : Buffer.concat(chunks)); };
    const request = client.get(new URL(path, base), { agent, rejectUnauthorized: false, headers: { 'accept-encoding': encoding } }, response => {
      const body = response.headers['content-encoding'] === 'gzip' ? response.pipe(zlib.createGunzip()) : response;
      response.on('data', chunk => { bytes += chunk.length; }); body.on('data', chunk => { chunks.push(chunk); onText?.(String(chunk)); }); body.on('error', () => done('broken'));
      body.on('end', () => done(response.statusCode === 200 ? '' : String(response.statusCode)));
    });
    const timer = setTimeout(() => { done('stuck'); request.destroy(); }, deadline);
    request.on('error', () => done('refused'));
  });
}
const until = Date.now() + seconds * 1000;
await Promise.all(Array.from({ length: visitors }, async (_, visitor) => {
  for (let turn = visitor; Date.now() < until; turn++) {
    const agent = new client.Agent({ keepAlive: true, maxSockets: 6 }), asked = new Map(); let tail = '';
    // scripts and styles are asked for while the page is still arriving
    await load(pages[turn % pages.length], agent, 'page', text => { tail = tail.slice(-300) + text; for (const [, path] of tail.matchAll(/(?:src|href)="(\/(?:_next\/static|fonts)\/[^"]+)"/g)) if (!asked.has(path)) asked.set(path, load(path, agent, 'asset')); });
    await Promise.all(asked.values());
    agent.destroy();
  }
}));
const at = (list, share) => Math.round([...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))] ?? 0);
const report = { visitors, seconds, encoding, pages_per_second: +(seen.page.length / seconds).toFixed(1), megabytes: +(bytes / 1e6).toFixed(1), problems: Object.fromEntries(wrong),
  page_ms: { p50: at(seen.page, .5), p95: at(seen.page, .95), max: at(seen.page, 1) }, asset_ms: { p50: at(seen.asset, .5), p95: at(seen.asset, .95), max: at(seen.asset, 1) } };
console.log(JSON.stringify(report));
process.exit(wrong.size ? 1 : 0);
