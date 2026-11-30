import { useEffect, useState } from 'react';
import { api, type Estimate, type HistoryRow, type Listing, type Stats } from './api';
import { egp, pricePerSqm, toQuery } from './format';

type Tab = 'dashboard' | 'estimate' | 'listings' | 'compare' | 'history' | 'admin';
const TABS: [Tab, string][] = [['dashboard', 'Dashboard'], ['estimate', 'Estimate'], ['listings', 'Listings'], ['compare', 'Compare'], ['history', 'History'], ['admin', 'Admin']];
const TYPES = ['apartment', 'villa', 'duplex', 'studio', 'townhouse'];

export function App() {
  const [tab, setTab] = useState<Tab>((location.hash.slice(1) as Tab) || 'dashboard');
  const [picked, setPicked] = useState<number[]>([]);
  useEffect(() => { location.hash = tab; }, [tab]);
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 4 ? [...p, id] : p));
  return (
    <div className="app">
      <header><h1>Real Estate Price Estimator</h1>
        <nav>{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}{k === 'compare' && picked.length ? ` (${picked.length})` : ''}</button>)}</nav></header>
      <main>
        {tab === 'dashboard' && <Dashboard />}
        {tab === 'estimate' && <EstimateForm />}
        {tab === 'listings' && <Listings picked={picked} toggle={toggle} goCompare={() => setTab('compare')} />}
        {tab === 'compare' && <Compare ids={picked} />}
        {tab === 'history' && <History />}
        {tab === 'admin' && <Admin />}
      </main>
    </div>
  );
}

function Err({ e }: { e: string }) { return e ? <p className="err">{e}</p> : null; }

function Dashboard() {
  const [s, setS] = useState<Stats | null>(null); const [e, setE] = useState('');
  useEffect(() => { api<Stats>('/stats').then(setS).catch((x) => setE(x.message)); }, []);
  if (e) return <Err e={e} />; if (!s) return <p>Loading...</p>;
  const max = Math.max(1, ...s.by_city.map((c) => c.avg_price_per_sqm));
  return <section><div className="cards"><div className="card"><b>{s.listing_count}</b><span>Listings</span></div><div className="card"><b>{s.estimate_count}</b><span>Estimates made</span></div></div>
    <h2>Average asking price per sqm, by city</h2>
    {s.by_city.length === 0 && <p>No listings yet. Add some in Admin.</p>}
    {s.by_city.map((c) => <div className="bar" key={c.city}><span>{c.city} ({c.count})</span><i style={{ width: `${(c.avg_price_per_sqm / max) * 100}%` }} /><em>{egp(c.avg_price_per_sqm)}</em></div>)}</section>;
}

function EstimateForm() {
  const [f, setF] = useState({ city: 'Cairo', district: '', property_type: 'apartment', area_sqm: '100', bedrooms: '2', bathrooms: '1', floor: '0', year_built: '', has_parking: false, has_elevator: false, has_garden: false, has_pool: false, description: '' });
  const [r, setR] = useState<Estimate | null>(null); const [e, setE] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k: string, v: string | boolean) => setF({ ...f, [k]: v });
  async function submit(ev: React.FormEvent) {
    ev.preventDefault(); setBusy(true); setE(''); setR(null);
    try { setR(await api<Estimate>('/estimate', { method: 'POST', body: { ...f, year_built: f.year_built || undefined } })); } catch (x) { setE((x as Error).message); } finally { setBusy(false); }
  }
  return <section className="two"><form onSubmit={submit}>
    <label>City<input required value={f.city} onChange={(x) => set('city', x.target.value)} /></label>
    <label>District<input required value={f.district} onChange={(x) => set('district', x.target.value)} /></label>
    <label>Type<select value={f.property_type} onChange={(x) => set('property_type', x.target.value)}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
    <label>Area (sqm)<input type="number" min="1" required value={f.area_sqm} onChange={(x) => set('area_sqm', x.target.value)} /></label>
    <label>Bedrooms<input type="number" min="0" value={f.bedrooms} onChange={(x) => set('bedrooms', x.target.value)} /></label>
    <label>Bathrooms<input type="number" min="0" value={f.bathrooms} onChange={(x) => set('bathrooms', x.target.value)} /></label>
    <label>Floor<input type="number" min="0" value={f.floor} onChange={(x) => set('floor', x.target.value)} /></label>
    <label>Year built<input type="number" value={f.year_built} onChange={(x) => set('year_built', x.target.value)} /></label>
    <div className="checks">{(['has_parking', 'has_elevator', 'has_garden', 'has_pool'] as const).map((k) => <label key={k}><input type="checkbox" checked={f[k]} onChange={(x) => set(k, x.target.checked)} />{k.slice(4)}</label>)}</div>
    <label>Description<textarea value={f.description} onChange={(x) => set('description', x.target.value)} /></label>
    <button disabled={busy}>{busy ? 'Estimating...' : 'Estimate price'}</button><Err e={e} /></form>
    <div>{r && <div className="result"><h2>{egp(r.price)}</h2>{r.low != null && <p>Range: {egp(r.low)} to {egp(r.high)}</p>}
      <p className={r.is_stub ? 'stub' : 'ok'}>{r.is_stub ? 'Demo estimate from a placeholder formula, not a trained ML model.' : `Model: ${r.model_version}`}</p>
      <h3>Similar listings</h3>{r.comparables.length === 0 ? <p>None found.</p> : <ul>{r.comparables.map((c) => <li key={c.id}>{c.title}: {c.area_sqm} sqm, {egp(c.asking_price)}</li>)}</ul>}</div>}</div></section>;
}

function Listings({ picked, toggle, goCompare }: { picked: number[]; toggle: (id: number) => void; goCompare: () => void }) {
  const [q, setQ] = useState({ city: '', district: '', property_type: '', min_price: '', max_price: '', min_bedrooms: '', sort: 'newest' });
  const [rows, setRows] = useState<Listing[]>([]); const [e, setE] = useState('');
  useEffect(() => { api<Listing[]>(`/listings${toQuery(q)}`).then(setRows).catch((x) => setE(x.message)); }, [q]);
  const set = (k: string, v: string) => setQ({ ...q, [k]: v });
  return <section><div className="filters">
    <input placeholder="City" value={q.city} onChange={(x) => set('city', x.target.value)} />
    <input placeholder="District" value={q.district} onChange={(x) => set('district', x.target.value)} />
    <select value={q.property_type} onChange={(x) => set('property_type', x.target.value)}><option value="">Any type</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
    <input placeholder="Min price" type="number" value={q.min_price} onChange={(x) => set('min_price', x.target.value)} />
    <input placeholder="Max price" type="number" value={q.max_price} onChange={(x) => set('max_price', x.target.value)} />
    <input placeholder="Min beds" type="number" value={q.min_bedrooms} onChange={(x) => set('min_bedrooms', x.target.value)} />
    <select value={q.sort} onChange={(x) => set('sort', x.target.value)}><option value="newest">Newest</option><option value="price_asc">Price up</option><option value="price_desc">Price down</option><option value="area_desc">Largest</option></select>
    <button disabled={picked.length < 2} onClick={goCompare}>Compare ({picked.length})</button></div><Err e={e} />
    <table><thead><tr><th /><th>Title</th><th>City</th><th>Type</th><th>Area</th><th>Beds</th><th>Price</th><th>Per sqm</th></tr></thead>
      <tbody>{rows.map((l) => <tr key={l.id}><td><input type="checkbox" checked={picked.includes(l.id)} onChange={() => toggle(l.id)} /></td><td>{l.title}</td><td>{l.city}, {l.district}</td><td>{l.property_type}</td><td>{l.area_sqm}</td><td>{l.bedrooms}</td><td>{egp(l.asking_price)}</td><td>{egp(pricePerSqm(l.asking_price, l.area_sqm))}</td></tr>)}</tbody></table>
    {rows.length === 0 && <p>No listings match.</p>}</section>;
}

function Compare({ ids }: { ids: number[] }) {
  const [rows, setRows] = useState<Listing[]>([]); const [e, setE] = useState('');
  useEffect(() => { if (ids.length >= 2) api<Listing[]>(`/compare?ids=${ids.join(',')}`).then(setRows).catch((x) => setE(x.message)); }, [ids]);
  if (ids.length < 2) return <p>Select 2 to 4 listings in the Listings tab first.</p>;
  const fields: [string, (l: Listing) => string][] = [['Location', (l) => `${l.city}, ${l.district}`], ['Type', (l) => l.property_type], ['Area', (l) => `${l.area_sqm} sqm`], ['Bedrooms', (l) => String(l.bedrooms)], ['Bathrooms', (l) => String(l.bathrooms)], ['Price', (l) => egp(l.asking_price)], ['Per sqm', (l) => egp(l.price_per_sqm)]];
  return <section><Err e={e} /><table><thead><tr><th />{rows.map((l) => <th key={l.id}>{l.title}</th>)}</tr></thead><tbody>{fields.map(([n, fn]) => <tr key={n}><th>{n}</th>{rows.map((l) => <td key={l.id}>{fn(l)}</td>)}</tr>)}</tbody></table></section>;
}

function History() {
  const [rows, setRows] = useState<HistoryRow[]>([]); const [e, setE] = useState('');
  useEffect(() => { api<HistoryRow[]>('/estimates').then(setRows).catch((x) => setE(x.message)); }, []);
  return <section><Err e={e} /><table><thead><tr><th>When</th><th>Property</th><th>Estimate</th><th>Model</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td>{new Date(r.created_at).toLocaleString()}</td><td>{String(r.input.property_type)}, {String(r.input.area_sqm)} sqm, {String(r.input.district)}</td><td>{egp(r.predicted_price)}</td><td>{r.model_version}</td></tr>)}</tbody></table>{rows.length === 0 && <p>No estimates yet.</p>}</section>;
}

function Admin() {
  const [token, setToken] = useState(sessionStorage.getItem('admin') ?? ''); const [csv, setCsv] = useState(''); const [msg, setMsg] = useState(''); const [e, setE] = useState('');
  const [rows, setRows] = useState<Listing[]>([]);
  const load = () => api<Listing[]>('/listings?limit=50').then(setRows).catch(() => {});
  useEffect(() => { load(); }, []);
  async function ingest() {
    setE(''); setMsg(''); sessionStorage.setItem('admin', token);
    try { const r = await api<{ received: number; inserted: number; rejected: number; errors: { row: number; problems: string[] }[] }>('/admin/ingest', { method: 'POST', token, body: { csv } });
      setMsg(`Received ${r.received}, inserted ${r.inserted}, rejected ${r.rejected}.` + r.errors.slice(0, 5).map((x) => ` Row ${x.row}: ${x.problems.join(', ')}.`).join('')); load(); } catch (x) { setE((x as Error).message); }
  }
  async function del(id: number) { try { await api(`/admin/listings/${id}`, { method: 'DELETE', token }); load(); } catch (x) { setE((x as Error).message); } }
  return <section><h2>Admin</h2><label>Admin token<input type="password" value={token} onChange={(x) => setToken(x.target.value)} /></label>
    <h3>Import dataset (CSV)</h3><p className="hint">Columns: title, city, district, property_type, area_sqm, bedrooms, bathrooms, asking_price (optional: floor, year_built, has_parking, has_elevator, has_garden, has_pool, description).</p>
    <textarea rows={6} value={csv} onChange={(x) => setCsv(x.target.value)} placeholder="Paste CSV here" /><button onClick={ingest} disabled={!csv || !token}>Import</button>
    {msg && <p className="ok">{msg}</p>}<Err e={e} />
    <h3>Latest listings</h3><table><tbody>{rows.map((l) => <tr key={l.id}><td>{l.title}</td><td>{l.source}</td><td>{egp(l.asking_price)}</td><td><button onClick={() => del(l.id)}>Delete</button></td></tr>)}</tbody></table></section>;
}
