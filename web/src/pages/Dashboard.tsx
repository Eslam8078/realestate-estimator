import { api, type Stats } from '../api';
import { useFetch } from '../hooks';
import { BubbleMap, Columns, Donut, HBars, LineChart } from '../components/charts';
import { Card, ErrorBox, Kpi, Skeleton, Empty } from '../components/ui';
import { compact, egp } from '../lib/format';
import { REGIONS } from '../lib/geo';

export function Dashboard() {
  const { data: s, error, loading, reload } = useFetch(() => api<Stats>('/stats'));
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (loading || !s) return <div className="grid"><Skeleton h={90} /><Skeleton h={90} /><Skeleton h={260} /><Skeleton h={260} /></div>;
  if (s.listing_count === 0) return <Empty title="No listings yet" hint="Import a dataset from the separate admin console to see market charts." action={<a className="btn" href="/admin">Open the admin console</a>} />;
  return (
    <div className="stack">
      <div className="kpis">
        <Kpi label="Listings" value={String(s.listing_count)} sub={`${s.by_city.length} cities`} />
        <Kpi label="Median asking price" value={egp(s.median_price)} />
        <Kpi label="Avg price per sqm" value={egp(s.avg_price_per_sqm)} />
        <Kpi label="Estimates made" value={String(s.estimate_count)} sub="see History" />
      </div>
      <div className="grid">
        <Card title="Price per sqm trend (monthly avg, EGP)"><LineChart data={s.trend.map((t) => ({ month: t.month, value: t.avg_price_per_sqm }))} /></Card>
        <Card title="Asking price distribution"><Columns data={s.price_histogram.map((b) => ({ label: `${compact(b.from)}`, value: b.count }))} /><p className="muted small">Listings per price band (EGP, band start).</p></Card>
        <Card title="Avg price per sqm by city"><HBars data={s.by_city.map((c) => ({ label: c.city, value: c.avg_price_per_sqm, note: `(${c.count})` }))} /></Card>
        <Card title="Listings by property type"><Donut data={s.by_type.map((t) => ({ label: t.type, value: t.count }))} /></Card>
        {s.by_company.length > 0 && <Card title="Avg price per sqm by company" ><HBars data={s.by_company.map((c) => ({ label: c.is_demo ? `${c.name} (demo)` : c.name, value: c.avg_price_per_sqm, note: `(${c.count})` }))} /><p className="muted small">Cheapest companies first. Names marked demo are synthetic, not real developers.</p></Card>}
      </div>
      <Card title="Where the listings are" right={<span className="muted small">Bubble = listings, colour = price per sqm (blue cheaper, red pricier). Approximate district centres.</span>}>
        <div className="maps">{REGIONS.map((r) => <BubbleMap key={r.id} region={r} points={s.by_district} />)}</div>
      </Card>
    </div>
  );
}
