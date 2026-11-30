import pg from 'pg';
import { readFileSync } from 'node:fs';

pg.types.setTypeParser(1082, (v) => v); // keep DATE columns as 'YYYY-MM-DD' strings

const COLS = ['title','description','city','district','property_type','area_sqm','bedrooms','bathrooms','floor','year_built','has_parking','has_elevator','has_garden','has_pool','asking_price','source','listed_on','company_id'];
const SORTS = { newest: 'listings.created_at desc, listings.id desc', price_asc: 'listings.asking_price asc', price_desc: 'listings.asking_price desc', area_desc: 'listings.area_sqm desc' };
const LISTING_SELECT = 'select listings.*, companies.name as company_name, companies.is_demo as company_is_demo from listings left join companies on companies.id = listings.company_id';

function matches(l, f) {
  if (f.city && l.city.toLowerCase() !== f.city.toLowerCase()) return false;
  if (f.district && !l.district.toLowerCase().includes(f.district.toLowerCase())) return false;
  if (f.property_type && l.property_type !== f.property_type) return false;
  if (f.min_price != null && l.asking_price < f.min_price) return false;
  if (f.max_price != null && l.asking_price > f.max_price) return false;
  if (f.min_bedrooms != null && l.bedrooms < f.min_bedrooms) return false;
  if (f.min_area != null && l.area_sqm < f.min_area) return false;
  return true;
}

/** In-memory store: used when DATABASE_URL is not set (dev, tests). Same interface as PgStore. */
export class MemoryStore {
  constructor() { this.listings = []; this.estimates = []; this.companies = []; this.nextL = 1; this.nextE = 1; this.nextC = 1; }
  async init() {}
  async addCompany(name, isDemo = false) {
    const n = String(name).trim();
    let c = this.companies.find((x) => x.name.toLowerCase() === n.toLowerCase());
    if (!c) { c = { id: this.nextC++, name: n, is_demo: isDemo, created_at: new Date().toISOString() }; this.companies.push(c); }
    return c;
  }
  async _resolve(rows) {
    const out = [];
    for (const r of rows) {
      const { company, company_is_demo, ...rest } = r;
      if (company) rest.company_id = (await this.addCompany(company, !!company_is_demo)).id;
      out.push(rest);
    }
    return out;
  }
  _withCompany(l) {
    const c = l.company_id ? this.companies.find((x) => x.id === l.company_id) : null;
    return { ...l, company_name: c?.name ?? null, company_is_demo: c ? c.is_demo : null };
  }
  async addListings(rows) {
    const out = [];
    for (const r of await this._resolve(rows)) {
      const l = { ...r, listed_on: r.listed_on || new Date().toISOString().slice(0, 10), id: this.nextL++, created_at: new Date().toISOString() };
      this.listings.push(l);
      out.push(l);
    }
    return out;
  }
  async listListings(f = {}) {
    const out = this.listings.filter((l) => matches(l, f));
    const s = f.sort || 'newest';
    out.sort((a, b) => s === 'price_asc' ? a.asking_price - b.asking_price : s === 'price_desc' ? b.asking_price - a.asking_price : s === 'area_desc' ? b.area_sqm - a.area_sqm : b.id - a.id);
    return out.slice(0, f.limit ?? 100).map((l) => this._withCompany(l));
  }
  async getListings(ids) { return this.listings.filter((l) => ids.includes(l.id)).map((l) => this._withCompany(l)); }
  async deleteListing(id) { const n = this.listings.length; this.listings = this.listings.filter((l) => l.id !== id); return n !== this.listings.length; }
  async listCompanies() {
    return this.companies.map((c) => {
      const ls = this.listings.filter((l) => l.company_id === c.id);
      const pp = ls.map((l) => l.asking_price / l.area_sqm);
      return { id: c.id, name: c.name, is_demo: c.is_demo, listings: ls.length, min_price_per_sqm: pp.length ? Math.round(Math.min(...pp)) : 0, avg_price_per_sqm: pp.length ? Math.round(pp.reduce((a, b) => a + b, 0) / pp.length) : 0 };
    }).sort((a, b) => (a.avg_price_per_sqm || Infinity) - (b.avg_price_per_sqm || Infinity));
  }
  /** Cheapest company listings for similar specs (same city + type; falls back to same city). */
  async bestOffers(f, limit = 3) {
    const withCo = this.listings.filter((l) => l.company_id && l.city.toLowerCase() === String(f.city).toLowerCase());
    let sim = withCo.filter((l) => l.property_type === f.property_type);
    if (!sim.length) sim = withCo;
    return sim.sort((a, b) => a.asking_price / a.area_sqm - b.asking_price / b.area_sqm).slice(0, limit)
      .map((l) => ({ ...this._withCompany(l), price_per_sqm: Math.round(l.asking_price / l.area_sqm) }));
  }
  /** Remove all demo-sourced data so the demo dataset can be regenerated. */
  async clearDemo() {
    const demoIds = new Set(this.companies.filter((c) => c.is_demo).map((c) => c.id));
    this.listings = this.listings.filter((l) => l.source !== 'demo' && !demoIds.has(l.company_id));
    this.companies = this.companies.filter((c) => !c.is_demo);
  }
  async addEstimate(e) { const r = { ...e, id: this.nextE++, created_at: new Date().toISOString() }; this.estimates.push(r); return r; }
  async listEstimates(limit = 50) { return [...this.estimates].reverse().slice(0, limit); }
  async stats() { return computeStats(this.listings.map((l) => this._withCompany(l)), this.estimates.length); }
  async ping() { return true; }
}

const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** All dashboard numbers come from here (one code path for memory and Postgres stores). */
export function computeStats(listings, estimateCount) {
  const ppsqm = (l) => l.asking_price / l.area_sqm;
  const group = (key) => {
    const m = new Map();
    for (const l of listings) { const k = key(l); if (k == null) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(l); }
    return m;
  };
  const by_city = [...group((l) => l.city)].map(([city, ls]) => ({ city, count: ls.length, avg_price_per_sqm: Math.round(ls.reduce((a, l) => a + ppsqm(l), 0) / ls.length) })).sort((a, b) => b.count - a.count);
  const by_type = [...group((l) => l.property_type)].map(([type, ls]) => ({ type, count: ls.length, avg_price: Math.round(ls.reduce((a, l) => a + l.asking_price, 0) / ls.length) })).sort((a, b) => b.count - a.count);
  const by_district = [...group((l) => `${l.city}|${l.district}`)].map(([k, ls]) => { const [city, district] = k.split('|'); return { city, district, count: ls.length, avg_price_per_sqm: Math.round(ls.reduce((a, l) => a + ppsqm(l), 0) / ls.length) }; }).sort((a, b) => b.count - a.count);
  const withCo = listings.filter((l) => l.company_name);
  const coMap = new Map();
  for (const l of withCo) { if (!coMap.has(l.company_name)) coMap.set(l.company_name, { is_demo: !!l.company_is_demo, ls: [] }); coMap.get(l.company_name).ls.push(l); }
  const by_company = [...coMap].map(([name, { is_demo, ls }]) => ({ name, is_demo, count: ls.length, avg_price_per_sqm: Math.round(ls.reduce((a, l) => a + ppsqm(l), 0) / ls.length), min_price_per_sqm: Math.round(Math.min(...ls.map(ppsqm))) })).sort((a, b) => a.avg_price_per_sqm - b.avg_price_per_sqm);
  const prices = listings.map((l) => l.asking_price);
  const max = Math.max(0, ...prices);
  const BUCKETS = 8;
  const step = max > 0 ? Math.ceil(max / BUCKETS / 500000) * 500000 : 1;
  const price_histogram = Array.from({ length: BUCKETS }, (_, i) => ({ from: i * step, to: (i + 1) * step, count: 0 }));
  for (const p of prices) price_histogram[Math.min(BUCKETS - 1, Math.floor(p / step))].count++;
  const months = group((l) => String(l.listed_on || l.created_at).slice(0, 7));
  const trend = [...months].map(([month, ls]) => ({ month, count: ls.length, avg_price_per_sqm: Math.round(ls.reduce((a, l) => a + ppsqm(l), 0) / ls.length) })).sort((a, b) => a.month.localeCompare(b.month));
  return {
    listing_count: listings.length,
    estimate_count: estimateCount,
    median_price: Math.round(median(prices)),
    avg_price_per_sqm: listings.length ? Math.round(listings.reduce((a, l) => a + ppsqm(l), 0) / listings.length) : 0,
    by_city, by_type, by_district, by_company, price_histogram, trend,
  };
}

const num = (r) => ({ ...r, id: Number(r.id), area_sqm: Number(r.area_sqm), asking_price: Number(r.asking_price), company_id: r.company_id == null ? null : Number(r.company_id) });

export class PgStore {
  // url: full connection string, or undefined to use the standard PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE env vars.
  constructor(url) {
    const host = url || process.env.PGHOST || '';
    const local = /localhost|127\.0\.0\.1/.test(host);
    this.pool = new pg.Pool({ ...(url ? { connectionString: url } : {}), ssl: local ? false : { rejectUnauthorized: false }, max: 3 });
  }
  async init() {
    const sql = readFileSync(new URL('../../db/schema.sql', import.meta.url), 'utf8');
    await this.pool.query(sql);
  }
  async addCompany(name, isDemo = false) {
    const q = await this.pool.query(
      'insert into companies(name, is_demo) values ($1, $2) on conflict (name) do update set name = excluded.name returning id, name, is_demo',
      [String(name).trim(), isDemo]);
    return { ...q.rows[0], id: Number(q.rows[0].id) };
  }
  async addListings(rows) {
    const out = [];
    for (const r of rows) {
      const { company, company_is_demo, ...rest } = r;
      if (company) rest.company_id = (await this.addCompany(company, !!company_is_demo)).id;
      const q = await this.pool.query(`insert into listings (${COLS.join(',')}) values (${COLS.map((_, i) => '$' + (i + 1)).join(',')}) returning *`, COLS.map((c) => rest[c] ?? null));
      out.push(num(q.rows[0]));
    }
    return out;
  }
  async listListings(f = {}) {
    const w = [], p = [];
    const add = (sql, v) => { p.push(v); w.push(sql.replace('?', '$' + p.length)); };
    if (f.city) add('lower(listings.city) = lower(?)', f.city);
    if (f.district) add('listings.district ilike ?', `%${f.district}%`);
    if (f.property_type) add('listings.property_type = ?', f.property_type);
    if (f.min_price != null) add('listings.asking_price >= ?', f.min_price);
    if (f.max_price != null) add('listings.asking_price <= ?', f.max_price);
    if (f.min_bedrooms != null) add('listings.bedrooms >= ?', f.min_bedrooms);
    if (f.min_area != null) add('listings.area_sqm >= ?', f.min_area);
    p.push(f.limit ?? 100);
    const q = await this.pool.query(`${LISTING_SELECT} ${w.length ? 'where ' + w.join(' and ') : ''} order by ${SORTS[f.sort] || SORTS.newest} limit $${p.length}`, p);
    return q.rows.map(num);
  }
  async getListings(ids) { return (await this.pool.query(`${LISTING_SELECT} where listings.id = any($1)`, [ids])).rows.map(num); }
  async deleteListing(id) { return (await this.pool.query('delete from listings where id = $1', [id])).rowCount > 0; }
  async listCompanies() {
    const q = await this.pool.query(`select c.id, c.name, c.is_demo, count(l.id)::int as listings,
        coalesce(min(l.asking_price / l.area_sqm), 0)::int as min_price_per_sqm,
        coalesce(avg(l.asking_price / l.area_sqm), 0)::int as avg_price_per_sqm
      from companies c left join listings l on l.company_id = c.id
      group by c.id order by case when count(l.id) = 0 then 1 else 0 end, avg_price_per_sqm asc`);
    return q.rows.map((r) => ({ ...r, id: Number(r.id), min_price_per_sqm: Number(r.min_price_per_sqm), avg_price_per_sqm: Number(r.avg_price_per_sqm) }));
  }
  /** Cheapest company listings for similar specs (same city + type; falls back to same city). */
  async bestOffers(f, limit = 3) {
    const sel = `select listings.*, companies.name as company_name, companies.is_demo as company_is_demo from listings join companies on companies.id = listings.company_id where lower(listings.city) = lower($1)`;
    let q = await this.pool.query(`${sel} and listings.property_type = $2 order by listings.asking_price / listings.area_sqm asc limit $3`, [f.city, f.property_type, limit]);
    if (!q.rows.length) q = await this.pool.query(`${sel} order by listings.asking_price / listings.area_sqm asc limit $2`, [f.city, limit]);
    return q.rows.map((r) => ({ ...num(r), price_per_sqm: Math.round(r.asking_price / r.area_sqm) }));
  }
  /** Remove all demo-sourced data so the demo dataset can be regenerated. */
  async clearDemo() {
    await this.pool.query("delete from listings where source = 'demo' or company_id in (select id from companies where is_demo)");
    await this.pool.query('delete from companies where is_demo');
  }
  async addEstimate(e) {
    const q = await this.pool.query('insert into estimates (input, predicted_price, low, high, model_version) values ($1,$2,$3,$4,$5) returning *', [e.input, e.predicted_price, e.low, e.high, e.model_version]);
    return { ...q.rows[0], id: Number(q.rows[0].id), predicted_price: Number(q.rows[0].predicted_price) };
  }
  async listEstimates(limit = 50) {
    return (await this.pool.query('select * from estimates order by id desc limit $1', [limit])).rows.map((r) => ({ ...r, id: Number(r.id), predicted_price: Number(r.predicted_price), low: r.low == null ? null : Number(r.low), high: r.high == null ? null : Number(r.high) }));
  }
  async stats() {
    const all = await this.listListings({ limit: 5000 });
    const e = (await this.pool.query('select count(*)::int c from estimates')).rows[0].c;
    return computeStats(all, e);
  }
  async ping() { await this.pool.query('select 1'); return true; }
}

export function createStore(env = process.env) {
  return env.DATABASE_URL || env.PGHOST ? new PgStore(env.DATABASE_URL) : new MemoryStore();
}
