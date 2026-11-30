import { api, type Listing } from '../api';
import { useFetch } from '../hooks';
import { Badge, Card, Empty, ErrorBox, Skeleton } from '../components/ui';
import { HBars } from '../components/charts';
import { egp } from '../lib/format';

export function Compare({ ids, go }: { ids: number[]; go: (t: string) => void }) {
  const ok = ids.length >= 2;
  const { data, error, loading, reload } = useFetch(() => (ok ? api<Listing[]>(`/compare?ids=${ids.join(',')}`) : Promise.resolve([] as Listing[])), [ids.join(',')]);
  if (!ok) return <Empty title="Pick 2 to 4 listings to compare" hint="Tick the boxes in the Listings tab." action={<button className="btn" onClick={() => go('listings')}>Open listings</button>} />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (loading || !data) return <Skeleton h={300} />;
  const best = data.reduce((a, b) => ((a.price_per_sqm ?? 1e12) <= (b.price_per_sqm ?? 1e12) ? a : b));
  const rows: [string, (l: Listing) => string][] = [['Location', (l) => `${l.city}, ${l.district}`], ['Type', (l) => l.property_type], ['Area', (l) => `${l.area_sqm} sqm`], ['Bedrooms', (l) => String(l.bedrooms)], ['Bathrooms', (l) => String(l.bathrooms)], ['Price', (l) => egp(l.asking_price)], ['Per sqm', (l) => egp(l.price_per_sqm)]];
  const name = (l: Listing) => l.title.length > 22 ? `${l.title.slice(0, 21)}…` : l.title;
  return (
    <div className="stack">
      <Card title="Side by side">
        <div className="tablewrap"><table className="cmp"><thead><tr><th />{data.map((l) => <th key={l.id}>{name(l)}{l.id === best.id && <> <Badge tone="green">Best value</Badge></>}</th>)}</tr></thead>
          <tbody>{rows.map(([n, fn]) => <tr key={n}><th>{n}</th>{data.map((l) => <td key={l.id}>{fn(l)}</td>)}</tr>)}</tbody></table></div>
        <p className="muted small">"Best value" means the lowest asking price per sqm. It ignores location, condition and features.</p>
      </Card>
      <div className="grid">
        <Card title="Asking price"><HBars data={data.map((l) => ({ label: name(l), value: l.asking_price }))} /></Card>
        <Card title="Price per sqm"><HBars data={data.map((l) => ({ label: name(l), value: l.price_per_sqm ?? 0 }))} /></Card>
        <Card title="Area (sqm)"><HBars data={data.map((l) => ({ label: name(l), value: l.area_sqm }))} format={(n) => `${n}`} /></Card>
      </div>
    </div>
  );
}
