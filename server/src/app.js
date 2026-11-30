import express from 'express';
import cors from 'cors';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { featuresSchema, listingSchema } from './schema.js';
import { parseCsv } from './csv.js';
import { demoListings } from './seedData.js';

const optNum = z.preprocess((v) => (v === '' || v == null ? undefined : v), z.coerce.number().optional());
const filterSchema = z.object({
  city: z.string().optional(), district: z.string().optional(), property_type: z.string().optional(),
  min_price: optNum, max_price: optNum, min_bedrooms: optNum, min_area: optNum,
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'area_desc']).optional(),
  limit: optNum,
});

export function createApp({ store, model, env = process.env, staticDir }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
  const bad = (res, err) => res.status(400).json({ error: 'validation_error', details: err.issues?.map((i) => `${i.path.join('.')}: ${i.message}`) ?? String(err) });

  function admin(req, res, next) {
    const token = env.ADMIN_TOKEN;
    if (!token) return res.status(503).json({ error: 'admin_disabled', message: 'Set ADMIN_TOKEN on the server to enable admin routes.' });
    const got = Buffer.from(String(req.get('x-admin-token') ?? ''));
    const want = Buffer.from(token);
    if (got.length !== want.length || !timingSafeEqual(got, want)) return res.status(401).json({ error: 'unauthorized' });
    next();
  }

  app.get('/api/health', wrap(async (_req, res) => {
    await store.ping();
    res.json({ ok: true, model: model.name });
  }));

  // Core feature: predict a price. Calls the model service, then logs it to history.
  app.post('/api/estimate', wrap(async (req, res) => {
    const p = featuresSchema.safeParse(req.body);
    if (!p.success) return bad(res, p.error);
    let out;
    try { out = await model.predict(p.data); }
    catch (e) { return res.status(502).json({ error: 'model_unavailable', message: e.message }); }
    const saved = await store.addEstimate({ input: p.data, predicted_price: out.price, low: out.low, high: out.high, model_version: out.model_version });
    // Comparables: same city + type, closest in area
    const comps = (await store.listListings({ city: p.data.city, property_type: p.data.property_type, limit: 200 }))
      .sort((a, b) => Math.abs(a.area_sqm - p.data.area_sqm) - Math.abs(b.area_sqm - p.data.area_sqm)).slice(0, 5);
    // Best offers: cheapest company listings for similar specs (per sqm).
    const offers = await store.bestOffers(p.data, 3);
    res.json({ id: saved.id, price: out.price, low: out.low, high: out.high, model_version: out.model_version, is_stub: out.model_version.startsWith('stub'), comparables: comps, offers });
  }));

  app.get('/api/estimates', wrap(async (_req, res) => res.json(await store.listEstimates(50))));

  app.get('/api/listings', wrap(async (req, res) => {
    const p = filterSchema.safeParse(req.query);
    if (!p.success) return bad(res, p.error);
    res.json(await store.listListings(p.data));
  }));

  app.get('/api/compare', wrap(async (req, res) => {
    const ids = String(req.query.ids ?? '').split(',').map(Number).filter(Number.isInteger);
    if (ids.length < 2 || ids.length > 4) return res.status(400).json({ error: 'pick 2 to 4 listings' });
    const rows = await store.getListings(ids);
    res.json(rows.map((l) => ({ ...l, price_per_sqm: Math.round(l.asking_price / l.area_sqm) })));
  }));

  // CSV exports (Excel opens these directly)
  const csvCell = (v) => { const t = v == null ? '' : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const toCsv = (cols, rows) => [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n';
  app.get('/api/export/listings.csv', wrap(async (req, res) => {
    const p = filterSchema.safeParse(req.query);
    if (!p.success) return bad(res, p.error);
    const rows = await store.listListings({ ...p.data, limit: 5000 });
    res.type('text/csv').set('content-disposition', 'attachment; filename="listings.csv"')
      .send(toCsv(['id', 'title', 'city', 'district', 'property_type', 'area_sqm', 'bedrooms', 'bathrooms', 'floor', 'year_built', 'asking_price', 'listed_on'], rows));
  }));
  app.get('/api/export/estimates.csv', wrap(async (_req, res) => {
    const rows = (await store.listEstimates(500)).map((e) => ({ id: e.id, created_at: e.created_at, city: e.input.city, district: e.input.district, property_type: e.input.property_type, area_sqm: e.input.area_sqm, bedrooms: e.input.bedrooms, predicted_price: e.predicted_price, low: e.low, high: e.high, model_version: e.model_version }));
    res.type('text/csv').set('content-disposition', 'attachment; filename="estimates.csv"')
      .send(toCsv(['id', 'created_at', 'city', 'district', 'property_type', 'area_sqm', 'bedrooms', 'predicted_price', 'low', 'high', 'model_version'], rows));
  }));

  app.get('/api/stats', wrap(async (_req, res) => res.json(await store.stats())));

  // Companies / developers, cheapest average price per sqm first.
  app.get('/api/companies', wrap(async (_req, res) => res.json(await store.listCompanies())));

  // ---- admin ----
  // Token check for the admin console sign-in.
  app.get('/api/admin/ping', admin, wrap(async (_req, res) => res.json({ ok: true })));
  app.post('/api/admin/listings', admin, wrap(async (req, res) => {
    const p = listingSchema.safeParse(req.body);
    if (!p.success) return bad(res, p.error);
    const [l] = await store.addListings([{ ...p.data, source: 'manual' }]);
    res.status(201).json(l);
  }));

  app.delete('/api/admin/listings/:id', admin, wrap(async (req, res) => {
    const ok = await store.deleteListing(Number(req.params.id));
    res.status(ok ? 200 : 404).json({ deleted: ok });
  }));

  /**
   * Data-ingest path. The data team's cleaned dataset goes in here.
   * Body: { "csv": "<csv text>" }  or  { "rows": [ {...}, ... ] }
   * Columns = listingSchema fields. Valid rows are inserted, bad rows are reported.
   */
  app.post('/api/admin/ingest', admin, wrap(async (req, res) => {
    let rows = req.body?.rows;
    if (typeof req.body?.csv === 'string') rows = parseCsv(req.body.csv);
    if (!Array.isArray(rows)) return res.status(400).json({ error: 'send {csv: "..."} or {rows: [...]}' });
    const good = [], errors = [];
    rows.forEach((r, i) => {
      const p = listingSchema.safeParse(r);
      if (p.success) good.push({ ...p.data, source: 'ingest' });
      else errors.push({ row: i + 1, problems: p.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`) });
    });
    const inserted = await store.addListings(good);
    res.json({ received: rows.length, inserted: inserted.length, rejected: errors.length, errors: errors.slice(0, 50) });
  }));

  /**
   * Regenerate the demo dataset: removes demo listings and demo companies,
   * then seeds a fresh synthetic set. Real (ingested/manual) data is untouched.
   */
  app.post('/api/admin/reseed-demo', admin, wrap(async (_req, res) => {
    await store.clearDemo();
    const inserted = await store.addListings(demoListings());
    res.json({ ok: true, demo_listings: inserted.length, demo_companies: (await store.listCompanies()).filter((c) => c.is_demo).length });
  }));

  if (staticDir) {
    app.use(express.static(staticDir));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile('index.html', { root: staticDir }));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json' });
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  });
  return app;
}
