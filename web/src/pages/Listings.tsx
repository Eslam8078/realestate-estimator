import { useState } from 'react';
import { api, type Listing } from '../api';
import { useFetch, useStored } from '../hooks';
import { Badge, Card, Empty, ErrorBox, Skeleton } from '../components/ui';
import { egp, pricePerSqm, toQuery } from '../lib/format';
import { downloadText, toCsv } from '../lib/calc';
import { TYPES } from './Estimate';

export function Listings({ picked, toggle, goCompare }: { picked: number[]; toggle: (id: number) => void; goCompare: () => void }) {
  const [q, setQ] = useState({ city: '', district: '', property_type: '', min_price: '', max_price: '', min_bedrooms: '', sort: 'newest' });
  const [saved, setSaved] = useStored<number[]>('saved-listings', []);
  const [onlySaved, setOnlySaved] = useState(false);
  const { data, error, loading, reload } = useFetch(() => api<Listing[]>(`/listings${toQuery(q)}`), [JSON.stringify(q)]);
  const set = (k: string, v: string) => setQ({ ...q, [k]: v });
  const rows = (data ?? []).filter((l) => !onlySaved || saved.includes(l.id));
  const toggleSaved = (id: number) => setSaved(saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id]);
  const reset = () => { setQ({ city: '', district: '', property_type: '', min_price: '', max_price: '', min_bedrooms: '', sort: 'newest' }); setOnlySaved(false); };
  return (
    <Card>
      <div className="filters">
        <input aria-label="City" placeholder="City" value={q.city} onChange={(e) => set('city', e.target.value)} />
        <input aria-label="District" placeholder="District" value={q.district} onChange={(e) => set('district', e.target.value)} />
        <select aria-label="Type" value={q.property_type} onChange={(e) => set('property_type', e.target.value)}><option value="">Any type</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
        <input aria-label="Min price" placeholder="Min price" type="number" value={q.min_price} onChange={(e) => set('min_price', e.target.value)} />
        <input aria-label="Max price" placeholder="Max price" type="number" value={q.max_price} onChange={(e) => set('max_price', e.target.value)} />
        <input aria-label="Min bedrooms" placeholder="Min beds" type="number" value={q.min_bedrooms} onChange={(e) => set('min_bedrooms', e.target.value)} />
        <select aria-label="Sort" value={q.sort} onChange={(e) => set('sort', e.target.value)}><option value="newest">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="area_desc">Largest first</option></select>
      </div>
      <div className="toolbar">
        <label className={`chip ${onlySaved ? 'on' : ''}`}><input type="checkbox" checked={onlySaved} onChange={(e) => setOnlySaved(e.target.checked)} />★ Saved only ({saved.length})</label>
        <span className="muted small grow">{loading ? 'Loading...' : `${rows.length} listing${rows.length === 1 ? '' : 's'}`}</span>
        <button className="btn ghost" disabled={!rows.length} onClick={() => downloadText('listings.csv', toCsv(['id', 'title', 'city', 'district', 'property_type', 'area_sqm', 'bedrooms', 'bathrooms', 'asking_price', 'listed_on'], rows as unknown as Record<string, unknown>[]))}>Export CSV</button>
        <button className="btn" disabled={picked.length < 2} onClick={goCompare}>Compare ({picked.length})</button>
      </div>
      {error && <ErrorBox message={error} retry={reload} />}
      {loading && !data ? <Skeleton h={300} /> : rows.length === 0 ? (
        <Empty title="No listings match" hint="Try removing a filter." action={<button className="btn ghost" onClick={reset}>Clear filters</button>} />
      ) : (
        <div className="tablewrap"><table className="rt">
          <thead><tr><th /><th>Property</th><th>Location</th><th>Area</th><th>Beds</th><th>Price</th><th>Per sqm</th></tr></thead>
          <tbody>{rows.map((l) => (
            <tr key={l.id}>
              <td className="acts"><button className={`star ${saved.includes(l.id) ? 'on' : ''}`} aria-label="Save listing" aria-pressed={saved.includes(l.id)} onClick={() => toggleSaved(l.id)}>★</button><input type="checkbox" aria-label="Select for comparison" checked={picked.includes(l.id)} onChange={() => toggle(l.id)} /></td>
              <td data-label="Property"><b>{l.title}</b> <Badge tone="gray">{l.property_type}</Badge>{l.company_name && <> <Badge tone={l.company_is_demo ? 'amber' : 'blue'}>{l.company_name}{l.company_is_demo ? ' (demo)' : ''}</Badge></>}</td>
              <td data-label="Location">{l.city}, {l.district}</td>
              <td data-label="Area">{l.area_sqm} sqm</td>
              <td data-label="Beds">{l.bedrooms}</td>
              <td data-label="Price"><b>{egp(l.asking_price)}</b></td>
              <td data-label="Per sqm">{egp(pricePerSqm(l.asking_price, l.area_sqm))}</td>
            </tr>))}</tbody>
        </table></div>
      )}
    </Card>
  );
}
