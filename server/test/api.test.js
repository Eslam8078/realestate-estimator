import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { MemoryStore } from '../src/store.js';
import { createModel } from '../src/model/index.js';
import { demoListings } from '../src/seedData.js';
import { parseCsv } from '../src/csv.js';

async function boot(env = { ADMIN_TOKEN: 'secret' }, model = createModel({})) {
  const store = new MemoryStore();
  await store.addListings(demoListings(20));
  const app = createApp({ store, model, env });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) }, body: opts.body && JSON.stringify(opts.body) }).then(async (r) => ({ status: r.status, body: await r.json() }));
  return { call, close: () => { server.close(); server.closeAllConnections(); }, store };
}
const input = { city: 'Cairo', district: 'Maadi', property_type: 'apartment', area_sqm: 120, bedrooms: 3, bathrooms: 2 };

test('estimate returns stub price, comparables and logs history', async () => {
  const { call, close, store } = await boot();
  await store.addListings([{ ...input, title: 'Comp', asking_price: 4000000, source: 'manual' }]);
  const r = await call('/api/estimate', { method: 'POST', body: input });
  assert.equal(r.status, 200);
  assert.ok(r.body.price > 0 && r.body.low < r.body.price && r.body.high > r.body.price);
  assert.equal(r.body.is_stub, true);
  assert.ok(r.body.comparables.length > 0);
  const h = await call('/api/estimates');
  assert.equal(h.body.length, 1);
  close();
});

test('estimate validates input', async () => {
  const { call, close } = await boot();
  const r = await call('/api/estimate', { method: 'POST', body: { ...input, area_sqm: -5 } });
  assert.equal(r.status, 400);
  close();
});

test('swappable model: remote model contract is used and failures give 502', async () => {
  const fake = { name: 'remote', predict: async () => ({ price: 999000, low: null, high: null, model_version: 'ml-1.0' }) };
  const a = await boot({}, fake);
  const r = await a.call('/api/estimate', { method: 'POST', body: input });
  assert.equal(r.body.price, 999000);
  assert.equal(r.body.is_stub, false);
  a.close();
  const broken = { name: 'remote', predict: async () => { throw new Error('down'); } };
  const b = await boot({}, broken);
  assert.equal((await b.call('/api/estimate', { method: 'POST', body: input })).status, 502);
  b.close();
});

test('createModel validates remote response shape', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ nope: 1 }), { status: 200 });
  const m = createModel({ MODEL_URL: 'http://x' });
  await assert.rejects(() => m.predict({}), /bad "price"/);
  globalThis.fetch = async () => new Response(JSON.stringify({ price: 5, model_version: 'v2' }), { status: 200 });
  assert.equal((await m.predict({})).model_version, 'v2');
  globalThis.fetch = orig;
});

test('listings filters and sorting', async () => {
  const { call, close } = await boot();
  const r = await call('/api/listings?city=Cairo&sort=price_asc');
  assert.ok(r.body.every((l) => l.city === 'Cairo'));
  for (let i = 1; i < r.body.length; i++) assert.ok(r.body[i - 1].asking_price <= r.body[i].asking_price);
  const r2 = await call('/api/listings?min_price=&max_price=1');
  assert.equal(r2.body.length, 0);
  close();
});

test('compare needs 2-4 ids', async () => {
  const { call, close } = await boot();
  assert.equal((await call('/api/compare?ids=1')).status, 400);
  const r = await call('/api/compare?ids=1,2,3');
  assert.equal(r.body.length, 3);
  assert.ok(r.body[0].price_per_sqm > 0);
  close();
});

test('admin routes require token', async () => {
  const { call, close } = await boot();
  assert.equal((await call('/api/admin/ingest', { method: 'POST', body: { rows: [] } })).status, 401);
  assert.equal((await call('/api/admin/ingest', { method: 'POST', headers: { 'x-admin-token': 'wrong!' }, body: { rows: [] } })).status, 401);
  close();
  const off = await boot({});
  assert.equal((await off.call('/api/admin/ingest', { method: 'POST', body: { rows: [] } })).status, 503);
  off.close();
});

test('ingest CSV: inserts valid rows, reports bad ones', async () => {
  const { call, close, store } = await boot();
  const before = store.listings.length;
  const csv = 'title,city,district,property_type,area_sqm,bedrooms,bathrooms,asking_price\n"Nice, bright flat",Cairo,Maadi,apartment,100,2,1,3000000\nBad,Cairo,Maadi,castle,100,2,1,3000000\n';
  const r = await call('/api/admin/ingest', { method: 'POST', headers: { 'x-admin-token': 'secret' }, body: { csv } });
  assert.equal(r.body.inserted, 1);
  assert.equal(r.body.rejected, 1);
  assert.equal(r.body.errors[0].row, 2);
  assert.equal(store.listings.length, before + 1);
  assert.equal(store.listings.at(-1).title, 'Nice, bright flat');
  assert.equal(store.listings.at(-1).source, 'ingest');
  close();
});

test('admin create and delete listing', async () => {
  const { call, close } = await boot();
  const h = { 'x-admin-token': 'secret' };
  const c = await call('/api/admin/listings', { method: 'POST', headers: h, body: { ...input, title: 'X', asking_price: 1000000 } });
  assert.equal(c.status, 201);
  assert.equal((await call(`/api/admin/listings/${c.body.id}`, { method: 'DELETE', headers: h })).body.deleted, true);
  assert.equal((await call(`/api/admin/listings/${c.body.id}`, { method: 'DELETE', headers: h })).status, 404);
  close();
});

test('csv parser handles quotes and CRLF', () => {
  assert.deepEqual(parseCsv('a,b\r\n"x,1","he said ""hi"""\r\n'), [{ a: 'x,1', b: 'he said "hi"' }]);
});

test('stats', async () => {
  const { call, close } = await boot();
  const r = await call('/api/stats');
  assert.equal(r.body.listing_count, 20);
  assert.ok(r.body.by_city.length > 0);
  close();
});
