import pg from 'pg';
import { readFileSync } from 'node:fs';

const COLS = ['title','description','city','district','property_type','area_sqm','bedrooms','bathrooms','floor','year_built','has_parking','has_elevator','has_garden','has_pool','asking_price','source'];
const SORTS = { newest: 'created_at desc, id desc', price_asc: 'asking_price asc', price_desc: 'asking_price desc', area_desc: 'area_sqm desc' };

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
  constructor() { this.listings = []; this.estimates = []; this.nextL = 1; this.nextE = 1; }
  async init() {}
  async addListings(rows) {
    return rows.map((r) => {
      const l = { ...r, id: this.nextL++, created_at: new Date().toISOString() };
      this.listings.push(l);
      return l;
    });
  }
  async listListings(f = {}) {
    const out = this.listings.filter((l) => matches(l, f));
    const s = f.sort || 'newest';
    out.sort((a, b) => s === 'price_asc' ? a.asking_price - b.asking_price : s === 'price_desc' ? b.asking_price - a.asking_price : s === 'area_desc' ? b.area_sqm - a.area_sqm : b.id - a.id);
    return out.slice(0, f.limit ?? 100);
  }
  async getListings(ids) { return this.listings.filter((l) => ids.includes(l.id)); }
  async deleteListing(id) { const n = this.listings.length; this.listings = this.listings.filter((l) => l.id !== id); return n !== this.listings.length; }
  async addEstimate(e) { const r = { ...e, id: this.nextE++, created_at: new Date().toISOString() }; this.estimates.push(r); return r; }
  async listEstimates(limit = 50) { return [...this.estimates].reverse().slice(0, limit); }
  async stats() { return computeStats(this.listings, this.estimates.length); }
  async ping() { return true; }
}

export function computeStats(listings, estimateCount) {
  const by = {};
  for (const l of listings) {
    const k = l.city;
    (by[k] ||= { city: k, count: 0, sum_ppsqm: 0 });
    by[k].count++; by[k].sum_ppsqm += l.asking_price / l.area_sqm;
  }
  return {
    listing_count: listings.length,
    estimate_count: estimateCount,
    by_city: Object.values(by).map((c) => ({ city: c.city, count: c.count, avg_price_per_sqm: Math.round(c.sum_ppsqm / c.count) })),
  };
}

const num = (r) => ({ ...r, id: Number(r.id), area_sqm: Number(r.area_sqm), asking_price: Number(r.asking_price) });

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
  async addListings(rows) {
    const out = [];
    for (const r of rows) {
      const q = await this.pool.query(`insert into listings (${COLS.join(',')}) values (${COLS.map((_, i) => '$' + (i + 1)).join(',')}) returning *`, COLS.map((c) => r[c] ?? null));
      out.push(num(q.rows[0]));
    }
    return out;
  }
  async listListings(f = {}) {
    const w = [], p = [];
    const add = (sql, v) => { p.push(v); w.push(sql.replace('?', '$' + p.length)); };
    if (f.city) add('lower(city) = lower(?)', f.city);
    if (f.district) add('district ilike ?', `%${f.district}%`);
    if (f.property_type) add('property_type = ?', f.property_type);
    if (f.min_price != null) add('asking_price >= ?', f.min_price);
    if (f.max_price != null) add('asking_price <= ?', f.max_price);
    if (f.min_bedrooms != null) add('bedrooms >= ?', f.min_bedrooms);
    if (f.min_area != null) add('area_sqm >= ?', f.min_area);
    p.push(f.limit ?? 100);
    const q = await this.pool.query(`select * from listings ${w.length ? 'where ' + w.join(' and ') : ''} order by ${SORTS[f.sort] || SORTS.newest} limit $${p.length}`, p);
    return q.rows.map(num);
  }
  async getListings(ids) { return (await this.pool.query('select * from listings where id = any($1)', [ids])).rows.map(num); }
  async deleteListing(id) { return (await this.pool.query('delete from listings where id = $1', [id])).rowCount > 0; }
  async addEstimate(e) {
    const q = await this.pool.query('insert into estimates (input, predicted_price, low, high, model_version) values ($1,$2,$3,$4,$5) returning *', [e.input, e.predicted_price, e.low, e.high, e.model_version]);
    return { ...q.rows[0], id: Number(q.rows[0].id), predicted_price: Number(q.rows[0].predicted_price) };
  }
  async listEstimates(limit = 50) {
    return (await this.pool.query('select * from estimates order by id desc limit $1', [limit])).rows.map((r) => ({ ...r, id: Number(r.id), predicted_price: Number(r.predicted_price), low: r.low == null ? null : Number(r.low), high: r.high == null ? null : Number(r.high) }));
  }
  async stats() {
    const l = (await this.pool.query('select city, count(*)::int as count, round(avg(asking_price/area_sqm))::int as avg_price_per_sqm from listings group by city order by count desc')).rows;
    const e = (await this.pool.query('select count(*)::int c from estimates')).rows[0].c;
    return { listing_count: l.reduce((a, b) => a + b.count, 0), estimate_count: e, by_city: l };
  }
  async ping() { await this.pool.query('select 1'); return true; }
}

export function createStore(env = process.env) {
  return env.DATABASE_URL || env.PGHOST ? new PgStore(env.DATABASE_URL) : new MemoryStore();
}
