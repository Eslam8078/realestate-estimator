import { api, type HistoryRow } from '../api';
import { useFetch } from '../hooks';
import { Badge, Card, Empty, ErrorBox, Skeleton } from '../components/ui';
import { egp } from '../lib/format';
import { downloadText, toCsv } from '../lib/calc';

export function History({ go }: { go: (t: string) => void }) {
  const { data, error, loading, reload } = useFetch(() => api<HistoryRow[]>('/estimates'));
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (loading || !data) return <Skeleton h={260} />;
  if (!data.length) return <Empty title="No estimates yet" hint="Run one and it will show up here." action={<button className="btn" onClick={() => go('estimate')}>New estimate</button>} />;
  const csv = () => downloadText('estimates.csv', toCsv(['id', 'created_at', 'city', 'district', 'property_type', 'area_sqm', 'predicted_price', 'low', 'high', 'model_version'], data.map((r) => ({ id: r.id, created_at: r.created_at, ...r.input, predicted_price: r.predicted_price, low: r.low, high: r.high, model_version: r.model_version }))));
  return (
    <Card title="Estimate history" right={<button className="btn ghost" onClick={csv}>Export CSV</button>}>
      <div className="tablewrap"><table className="rt"><thead><tr><th>When</th><th>Property</th><th>Estimate</th><th>Range</th><th>Model</th></tr></thead>
        <tbody>{data.map((r) => (
          <tr key={r.id}><td data-label="When">{new Date(r.created_at).toLocaleString()}</td>
            <td data-label="Property">{String(r.input.property_type)}, {String(r.input.area_sqm)} sqm, {String(r.input.district)}</td>
            <td data-label="Estimate"><b>{egp(r.predicted_price)}</b></td>
            <td data-label="Range">{r.low != null ? `${egp(r.low)} to ${egp(r.high)}` : '-'}</td>
            <td data-label="Model"><Badge tone={r.model_version.startsWith('stub') ? 'amber' : 'green'}>{r.model_version}</Badge></td></tr>))}</tbody></table></div>
    </Card>
  );
}
