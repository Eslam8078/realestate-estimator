import { useState } from 'react';
import { api, type Estimate, type Stats } from '../api';
import { useFetch } from '../hooks';
import { Badge, Card, ErrorBox } from '../components/ui';
import { egp } from '../lib/format';
import { monthlyPayment, pctDiff, rangePosition } from '../lib/calc';

export const TYPES = ['apartment', 'villa', 'duplex', 'studio', 'townhouse'];
const FEATURES = [['has_parking', 'Parking'], ['has_elevator', 'Elevator'], ['has_garden', 'Garden'], ['has_pool', 'Pool']] as const;

function Mortgage({ price }: { price: number }) {
  const [down, setDown] = useState(20), [rate, setRate] = useState(20), [years, setYears] = useState(10);
  const m = monthlyPayment(price, down, rate, years);
  return (
    <div className="mortgage">
      <h3>Monthly payment calculator</h3>
      <div className="row3">
        <label>Down payment %<input type="number" min="0" max="90" value={down} onChange={(e) => setDown(+e.target.value)} /></label>
        <label>Interest % / year<input type="number" min="0" max="60" step="0.5" value={rate} onChange={(e) => setRate(+e.target.value)} /></label>
        <label>Years<input type="number" min="1" max="30" value={years} onChange={(e) => setYears(+e.target.value)} /></label>
      </div>
      <p className="payment"><b>{egp(Math.round(m))}</b> per month</p>
      <p className="muted small">Illustrative only. Real offers depend on the bank.</p>
    </div>
  );
}

function Result({ r, ppsqm, area, city, market }: { r: Estimate; ppsqm: number; area: number; city: string; market?: number }) {
  const pos = r.low != null && r.high != null ? rangePosition(r.price, r.low, r.high) : null;
  const diff = market ? pctDiff(ppsqm, market) : null;
  return (
    <div className="stack">
      <Card className="result">
        <div className="result-top"><span className="muted">Estimated price</span>{r.is_stub ? <Badge tone="amber">Placeholder model</Badge> : <Badge tone="green">{r.model_version}</Badge>}</div>
        <div className="result-price">{egp(r.price)}</div>
        <div className="muted">{egp(Math.round(ppsqm))} per sqm for {area} sqm</div>
        {r.low != null && r.high != null && (
          <div className="gauge" aria-label="Price range">
            <div className="gauge-bar"><i style={{ left: `${pos}%` }} /></div>
            <div className="gauge-l"><span>{egp(r.low)}</span><span>{egp(r.high)}</span></div>
          </div>
        )}
        {diff != null && <p className={`vs ${diff > 0 ? 'up' : 'down'}`}>{Math.abs(diff).toFixed(1)}% {diff > 0 ? 'above' : 'below'} the average asking price per sqm in {city} ({egp(market)}).</p>}
        {r.is_stub && <p className="stub">This number comes from a hand-written placeholder formula, not a trained machine-learning model. It will be replaced when the data team's model is connected.</p>}
      </Card>
      <Card title="Best offers from companies" >
        {r.offers.length === 0 ? <p className="muted">No company listings match these specs yet.</p> : (
          <ul className="offers">{r.offers.map((o, i) => (
            <li key={o.id} className={i === 0 ? 'best' : ''}>
              <div className="offer-main">
                <b>{o.company_name}</b>
                {o.company_is_demo ? <Badge tone="amber">Demo</Badge> : null}
                {i === 0 ? <Badge tone="green">Best price</Badge> : null}
                <span className="muted small">{o.title} · {o.area_sqm} sqm, {o.bedrooms} bd</span>
              </div>
              <div className="offer-price"><b>{egp(o.asking_price)}</b><span className="muted small">{egp(o.price_per_sqm)}/sqm</span></div>
            </li>))}</ul>
        )}
        <p className="muted small">Cheapest asking price per sqm among companies with similar listings in the same city. Demo companies are synthetic, not real developers.</p>
      </Card>
      <Card><Mortgage price={r.price} /></Card>
      <Card title="Similar listings">
        {r.comparables.length === 0 ? <p className="muted">No similar listings in the database yet.</p> :
          <ul className="comps">{r.comparables.map((c) => <li key={c.id}><div><b>{c.title}</b><span className="muted small">{c.area_sqm} sqm, {c.bedrooms} bd</span></div><div className="comp-p">{egp(c.asking_price)}</div></li>)}</ul>}
      </Card>
    </div>
  );
}

export function EstimateForm() {
  const [f, setF] = useState({ city: 'Cairo', district: 'Maadi', property_type: 'apartment', area_sqm: '120', bedrooms: '3', bathrooms: '2', floor: '2', year_built: '', has_parking: false, has_elevator: false, has_garden: false, has_pool: false, description: '' });
  const [r, setR] = useState<{ est: Estimate; ppsqm: number; area: number; city: string } | null>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const { data: stats } = useFetch(() => api<Stats>('/stats'));
  const set = (k: string, v: string | boolean) => setF({ ...f, [k]: v });
  async function submit(ev: React.FormEvent) {
    ev.preventDefault(); setBusy(true); setErr('');
    try {
      const est = await api<Estimate>('/estimate', { method: 'POST', body: { ...f, year_built: f.year_built || undefined } });
      setR({ est, ppsqm: est.price / +f.area_sqm, area: +f.area_sqm, city: f.city });
    } catch (x) { setErr((x as Error).message); setR(null); } finally { setBusy(false); }
  }
  const market = r ? stats?.by_city.find((c) => c.city.toLowerCase() === r.city.toLowerCase())?.avg_price_per_sqm : undefined;
  return (
    <div className="two">
      <Card title="Describe the property">
        <form onSubmit={submit} className="form">
          <div className="row2">
            <label>City<input required value={f.city} onChange={(e) => set('city', e.target.value)} list="cities" /></label>
            <label>District<input required value={f.district} onChange={(e) => set('district', e.target.value)} /></label>
          </div>
          <datalist id="cities">{(stats?.by_city ?? []).map((c) => <option key={c.city} value={c.city} />)}</datalist>
          <div className="row2">
            <label>Type<select value={f.property_type} onChange={(e) => set('property_type', e.target.value)}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label>Area (sqm)<input type="number" min="1" required value={f.area_sqm} onChange={(e) => set('area_sqm', e.target.value)} /></label>
          </div>
          <div className="row3">
            <label>Bedrooms<input type="number" min="0" value={f.bedrooms} onChange={(e) => set('bedrooms', e.target.value)} /></label>
            <label>Bathrooms<input type="number" min="0" value={f.bathrooms} onChange={(e) => set('bathrooms', e.target.value)} /></label>
            <label>Floor<input type="number" min="0" value={f.floor} onChange={(e) => set('floor', e.target.value)} /></label>
          </div>
          <label>Year built (optional)<input type="number" value={f.year_built} onChange={(e) => set('year_built', e.target.value)} /></label>
          <div className="chips">{FEATURES.map(([k, l]) => <label key={k} className={`chip ${f[k] ? 'on' : ''}`}><input type="checkbox" checked={f[k]} onChange={(e) => set(k, e.target.checked)} />{l}</label>)}</div>
          <label>Description (optional)<textarea rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} /></label>
          <button className="btn" disabled={busy}>{busy ? 'Estimating...' : 'Estimate price'}</button>
          {err && <ErrorBox message={err} />}
        </form>
      </Card>
      <div>{r ? <Result r={r.est} ppsqm={r.ppsqm} area={r.area} city={r.city} market={market} /> : <Card><div className="placeholder-res"><div className="empty-icon" aria-hidden>📈</div><p>Fill in the property details and press <b>Estimate price</b>.</p></div></Card>}</div>
    </div>
  );
}
