import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { ApiRequestError, apiOrigin, cacheSeconds, arrayData, requestApi, requestArray, optionalEnrichment } from '../apps/web/src/lib/api-client.ts';

test('readiness contract tracks every checked-in migration and exact checksum', () => {
  const contract = JSON.parse(readFileSync('apps/api/src/schema-contract.json', 'utf8'));
  const files = readdirSync('packages/database/migrations').filter(file => file.endsWith('.sql')).sort();
  assert.deepEqual(Object.keys(contract), files);
  for (const file of files) assert.equal(contract[file], createHash('sha256').update(readFileSync(`packages/database/migrations/${file}`)).digest('hex'));
});

test('production requires an explicit server-only origin; development alone gets loopback fallback', () => {
  assert.equal(apiOrigin(undefined, false), 'http://127.0.0.1:3001');
  assert.equal(apiOrigin('http://api:3001', true), 'http://api:3001');
  for (const value of [undefined, '', ' http://api:3001', 'http://user:secret-canary@api:3001', 'http://api:3001/api', 'http://api:3001/?secret-canary', 'file:///tmp/a']) {
    assert.throws(() => apiOrigin(value, true), error => error.reason === 'configuration' && !error.message.includes('secret-canary'));
  }
});

const options = { base: 'http://fixture.invalid', production: true };
test('essential data preserves HTTP, transport, malformed JSON and envelope failures', async () => {
  for (const status of [404, 500, 503]) {
    await assert.rejects(requestApi('/api/drivers/72?token=secret-canary', { ...options, request: async () => new Response('', { status }), log: record => {
      assert.equal(record.endpoint, '/api/drivers/:id');
      assert.ok(!JSON.stringify(record).includes('secret-canary'));
    } }), error => error instanceof ApiRequestError && error.status === status);
  }
  await assert.rejects(requestApi('/api/seasons/2025', { ...options, request: async () => { throw new Error('secret-canary'); }, log: () => {} }), { reason: 'transport' });
  await assert.rejects(requestApi('/api/circuits/45', { ...options, request: async () => new Response('<html>secret-canary</html>'), log: () => {} }), { reason: 'contract' });
  for (const payload of [null, {}, { data: null }, { data: {} }]) assert.throws(() => arrayData(payload), { reason: 'contract' });
  assert.deepEqual(arrayData({ data: [] }), []);
});

test('the request budget bounds waiting for headers and JSON body', async () => {
  for (const body of [false, true]) {
    let observedSignal;
    const pending = requestApi('/api/races/1', { ...options, timeoutMs: 10, log: () => {}, request: async (_url, { signal }) => {
      observedSignal = signal;
      const wait = () => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      if (body) return { ok: true, text: wait };
      return wait();
    } });
    // AbortSignal.timeout is unref'd; retain a timer while testing synthetic I/O.
    const keepAlive = setTimeout(() => {}, 200);
    await assert.rejects(pending, { reason: 'timeout' });
    clearTimeout(keepAlive);
    assert.equal(observedSignal.aborted, true);
  }
});

test('an answer is reused only for the set time and never for withdrawable texts, searches or failures', async () => {
  let calls = 0; const ask = (path, change = {}) => requestApi(path, { ...options, keepSeconds: 60, log: () => {}, request: async () => { calls += 1; return new Response(JSON.stringify({ data: [calls] })); }, ...change });
  const first = await ask('/api/test-cache/1'); first.data.push('changed by a caller');
  assert.deepEqual(await ask('/api/test-cache/1'), { data: [1] }); assert.equal(calls, 1);
  for (const path of ['/api/drivers/1/article?locale=uk', '/api/lineage/network', '/api/drivers?q=senna']) { const before = calls; await ask(path); await ask(path); assert.equal(calls, before + 2, path); }
  await ask('/api/test-cache/2', { keepSeconds: 0 }); const before = calls; await ask('/api/test-cache/2', { keepSeconds: 0 }); assert.equal(calls, before + 1);
  for (const marked of ['no-store', 'private, no-store, max-age=0', 'Private']) { const from = calls, request = async () => { calls += 1; return new Response('{"data":[]}', { headers: { 'cache-control': marked } }); }; await ask(`/api/test-cache/${marked.length}`, { request }); await ask(`/api/test-cache/${marked.length}`, { request }); assert.equal(calls, from + 2, marked); }
  const answers = await Promise.all(['uk', 'en'].map(locale => ask(`/api/test-cache/9?locale=${locale}`))); assert.notDeepEqual(answers[0], answers[1], 'every address has its own answer');
  const sent = []; await ask('/api/test-cache/10', { request: async (_url, init) => { sent.push(init); return new Response('{"data":[]}'); } }); assert.equal(sent[0].headers, undefined, 'no visitor header or cookie reaches the archive, so nothing personal can come back');
  await assert.rejects(ask('/api/test-cache/3', { request: async () => new Response('', { status: 503 }) }), { reason: 'http' });
  assert.ok((await ask('/api/test-cache/3')).data.length, 'a failure is not remembered');
  assert.equal(cacheSeconds(undefined), 0); assert.equal(cacheSeconds('60'), 60); assert.equal(cacheSeconds('-5'), 0);
});

test('a kept answer ends with its time', async context => {
  context.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  let calls = 0; const ask = () => requestApi('/api/test-cache/time', { ...options, keepSeconds: 60, request: async () => new Response(JSON.stringify({ data: [++calls] })) });
  await ask(); context.mock.timers.tick(59_000); await ask(); assert.equal(calls, 1);
  context.mock.timers.tick(2_000); assert.deepEqual(await ask(), { data: [2] });
});

test('optional enrichment distinguishes absent content from an outage and never swallows programming errors', async () => {
  assert.deepEqual(await optionalEnrichment(async () => null), { status: 'available', value: null });
  assert.deepEqual(await optionalEnrichment(async () => { throw new ApiRequestError('http', 503); }), { status: 'unavailable', value: null });
  await assert.rejects(optionalEnrichment(async () => { throw new TypeError('bug'); }), TypeError);
});


test('optional record connections distinguish an empty archive from HTTP and envelope failures', async () => {
  const path = '/api/constructors/114/seasons/1988/drivers?private=secret-canary';
  const diagnostics = [];
  const load = payload => optionalEnrichment(() => requestArray(path, { ...options,
    log: record => diagnostics.push(record), request: async () => new Response(JSON.stringify(payload)) }));
  assert.deepEqual(await load({ data: [] }), { status: 'available', value: [] });
  assert.deepEqual(await load({ data: [{ driver_id: '72', driver_name: 'Recorded driver' }] }),
    { status: 'available', value: [{ driver_id: '72', driver_name: 'Recorded driver' }] });
  assert.deepEqual(await load({ data: null }), { status: 'unavailable', value: null });
  assert.deepEqual(diagnostics, [{ event: 'archive_api_failed', endpoint: '/api/constructors/:id/seasons/:id/drivers', reason: 'contract' }]);
  assert.deepEqual(await optionalEnrichment(() => requestArray(path, { ...options,
    log: () => {}, request: async () => new Response('', { status: 503 }) })), { status: 'unavailable', value: null });
  await assert.rejects(requestArray(path, { ...options, log: () => {},
    request: async () => new Response('', { status: 503 }) }), { status: 503 });
});
