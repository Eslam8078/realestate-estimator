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
  return { base, call, close: () => { server.close(); server.closeAllConnections(); }, store };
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

test('createModel: remote contract is used, failures fall back to the labelled stub', async () => {
  const orig = globalThis.fetch;
  const feat = { city: 'Cairo', district: 'Maadi', property_type: 'apartment', area_sqm: 100, bedrooms: 2, bathrooms: 1 };
  const m = createModel({ MODEL_URL: 'http://x' });
  globalThis.fetch = async () => new Response(JSON.stringify({ nope: 1 }), { status: 200 });
  const bad = await m.predict(feat);
  assert.ok(bad.model_version.startsWith('stub'), 'bad remote answer falls back to the stub, labelled');
  globalThis.fetch = async () => { throw new Error('connection refused'); };
  const down = await m.predict(feat);
  assert.ok(down.model_version.startsWith('stub'), 'unreachable remote falls back to the stub, labelled');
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

test('stats: totals, histogram, types, districts, monthly trend', async () => {
  const { call, close } = await boot();
  const r = (await call('/api/stats')).body;
  assert.equal(r.listing_count, 20);
  assert.ok(r.by_city.length > 0 && r.by_type.length > 0 && r.by_district.length > 0);
  assert.equal(r.price_histogram.reduce((a, b) => a + b.count, 0), 20);
  assert.equal(r.trend.reduce((a, b) => a + b.count, 0), 20);
  assert.ok(r.trend.every((t, i, a) => i === 0 || a[i - 1].month < t.month));
  assert.ok(r.median_price > 0 && r.avg_price_per_sqm > 0);
  close();
});

test('stats on empty store do not crash', async () => {
  const { computeStats } = await import('../src/store.js');
  const s = computeStats([], 0);
  assert.equal(s.listing_count, 0);
  assert.equal(s.median_price, 0);
  assert.equal(s.price_histogram.length, 8);
});

test('CSV export of listings and estimates', async () => {
  const { base, call, close } = await boot();
  await call('/api/estimate', { method: 'POST', body: input });
  const l = await fetch(`${base}/api/export/listings.csv?city=Cairo`);
  assert.match(l.headers.get('content-type'), /text\/csv/);
  const lines = (await l.text()).trim().split('\n');
  assert.ok(lines[0].startsWith('id,title,city'));
  assert.ok(lines.slice(1).every((x) => x.includes('Cairo')));
  const e = (await (await fetch(`${base}/api/export/estimates.csv`)).text()).trim().split('\n');
  assert.equal(e.length, 2);
  assert.ok(e[1].includes('stub-0.1'));
  close();
});

test('companies: demo seed is flagged, stats aggregate per company', async () => {
  const { call, close } = await boot();
  const r = (await call('/api/companies')).body;
  assert.ok(r.length > 0);
  assert.ok(r.every((c) => c.is_demo === true), 'seed companies are all flagged demo');
  assert.ok(r.every((c) => c.listings > 0 && c.min_price_per_sqm > 0));
  const s = (await call('/api/stats')).body;
  assert.ok(s.by_company.length > 0);
  assert.ok(s.by_company.every((c) => c.is_demo));
  close();
});

test('estimate returns best offers by company, cheapest per sqm first, demo-flagged', async () => {
  const { call, close, store } = await boot();
  await store.addCompany('Real Developer Co', false);
  await store.addListings([
    { ...input, title: 'Cheap', asking_price: 2000000, source: 'ingest', company: 'Real Developer Co' },
    { ...input, title: 'Pricey', asking_price: 9000000, source: 'ingest', company: 'Real Developer Co' },
  ]);
  const r = await call('/api/estimate', { method: 'POST', body: input });
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body.offers) && r.body.offers.length > 0);
  for (let i = 1; i < r.body.offers.length; i++) assert.ok(r.body.offers[i - 1].price_per_sqm <= r.body.offers[i].price_per_sqm);
  const cheap = r.body.offers.find((o) => o.title === 'Cheap');
  assert.equal(cheap.company_name, 'Real Developer Co');
  assert.equal(cheap.company_is_demo, false, 'ingested companies are not flagged demo');
  close();
});

test('ingest CSV with a company column creates a non-demo company', async () => {
  const { call, close } = await boot();
  const csv = 'title,city,district,property_type,area_sqm,bedrooms,bathrooms,asking_price,company\nFlat,Cairo,Maadi,apartment,100,2,1,3000000,Real Developer Co\n';
  const r = await call('/api/admin/ingest', { method: 'POST', headers: { 'x-admin-token': 'secret' }, body: { csv } });
  assert.equal(r.body.inserted, 1);
  const cs = (await call('/api/companies')).body;
  const rc = cs.find((c) => c.name === 'Real Developer Co');
  assert.ok(rc && rc.is_demo === false && rc.listings === 1);
  close();
});

test('admin ping gates the console; reseed regenerates demo data only', async () => {
  const { call, close, store } = await boot();
  assert.equal((await call('/api/admin/ping')).status, 401);
  const h = { 'x-admin-token': 'secret' };
  assert.equal((await call('/api/admin/ping', { headers: h })).body.ok, true);
  await store.addListings([{ ...input, title: 'Real row', asking_price: 1000000, source: 'ingest', company: 'Real Developer Co' }]);
  const r = await call('/api/admin/reseed-demo', { method: 'POST', headers: h });
  assert.equal(r.body.ok, true);
  assert.equal(r.body.demo_companies, 6);
  assert.ok(store.listings.some((l) => l.title === 'Real row'), 'real data survives reseed');
  assert.equal(store.listings.filter((l) => l.source === 'demo').length, 60, 'fresh demo set seeded');
  assert.equal(store.companies.length, 7, '6 demo companies + the real one');
  assert.equal(store.companies.find((c) => c.name === 'Real Developer Co').is_demo, false);
  close();
});
