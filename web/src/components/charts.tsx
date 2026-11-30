import { compact, monthLabel } from '../lib/format';
import { niceMax } from '../lib/calc';
import { coordOf, project, type Region } from '../lib/geo';

export const PALETTE = ['#2563eb', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#06b6d4'];

export function HBars({ data, format = (n: number) => compact(n) }: { data: { label: string; value: number; note?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="hbars" role="list">
      {data.map((d, i) => (
        <div className="hbar" role="listitem" key={d.label}>
          <span className="hbar-label">{d.label}{d.note && <small> {d.note}</small>}</span>
          <span className="hbar-track"><i style={{ width: `${(d.value / max) * 100}%`, background: PALETTE[i % PALETTE.length] }} /></span>
          <span className="hbar-val">{format(d.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function Columns({ data }: { data: { label: string; value: number }[] }) {
  const W = 480, H = 220, P = 30;
  const max = niceMax(Math.max(1, ...data.map((d) => d.value)));
  const bw = (W - P * 2) / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Column chart">
      {[0, 0.5, 1].map((t) => (<g key={t}><line x1={P} x2={W - P} y1={H - P - t * (H - P * 2)} y2={H - P - t * (H - P * 2)} className="grid" /><text x={P - 4} y={H - P - t * (H - P * 2) + 3} textAnchor="end" className="axis">{compact(max * t)}</text></g>))}
      {data.map((d, i) => {
        const h = (d.value / max) * (H - P * 2);
        return (<g key={d.label}><rect x={P + i * bw + 4} y={H - P - h} width={bw - 8} height={Math.max(h, 0)} rx="3" fill="#2563eb" opacity="0.9"><title>{d.label}: {d.value}</title></rect>
          <text x={P + i * bw + bw / 2} y={H - 10} textAnchor="middle" className="axis">{d.label}</text></g>);
      })}
    </svg>
  );
}

export function LineChart({ data }: { data: { month: string; value: number }[] }) {
  const W = 480, H = 220, P = 36;
  if (data.length < 2) return <p className="muted">Not enough history for a trend yet.</p>;
  const vals = data.map((d) => d.value);
  const lo = Math.min(...vals) * 0.95, hi = Math.max(...vals) * 1.03;
  const x = (i: number) => P + (i / (data.length - 1)) * (W - P * 2);
  const y = (v: number) => H - P - ((v - lo) / (hi - lo || 1)) * (H - P * 2);
  const pts = data.map((d, i) => `${x(i)},${y(d.value)}`).join(' ');
  const area = `${P},${H - P} ${pts} ${W - P},${H - P}`;
  const step = Math.ceil(data.length / 6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Price per square metre trend">
      {[0, 0.5, 1].map((t) => (<g key={t}><line x1={P} x2={W - P} y1={H - P - t * (H - P * 2)} y2={H - P - t * (H - P * 2)} className="grid" /><text x={P - 4} y={H - P - t * (H - P * 2) + 3} textAnchor="end" className="axis">{compact(lo + (hi - lo) * t)}</text></g>))}
      <polygon points={area} fill="#2563eb" opacity="0.1" />
      <polyline points={pts} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinejoin="round" />
      {data.map((d, i) => (<g key={d.month}><circle cx={x(i)} cy={y(d.value)} r="3.5" fill="#fff" stroke="#2563eb" strokeWidth="2"><title>{monthLabel(d.month)}: {Math.round(d.value).toLocaleString()} EGP/sqm</title></circle>
        {i % step === 0 && <text x={x(i)} y={H - 10} textAnchor="middle" className="axis">{monthLabel(d.month)}</text>}</g>))}
    </svg>
  );
}

export function Donut({ data }: { data: { label: string; value: number }[] }) {
  const total = data.reduce((a, d) => a + d.value, 0) || 1;
  const R = 60, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 160 160" className="donut" role="img" aria-label="Share by property type">
        <circle cx="80" cy="80" r={R} fill="none" stroke="#eef1f6" strokeWidth="24" />
        {data.map((d, i) => { const len = (d.value / total) * C; const el = (<circle key={d.label} cx="80" cy="80" r={R} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="24" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} transform="rotate(-90 80 80)"><title>{d.label}: {d.value}</title></circle>); acc += len; return el; })}
        <text x="80" y="78" textAnchor="middle" className="donut-n">{total}</text><text x="80" y="95" textAnchor="middle" className="axis">listings</text>
      </svg>
      <ul className="legend">{data.map((d, i) => <li key={d.label}><i style={{ background: PALETTE[i % PALETTE.length] }} />{d.label} <b>{Math.round((d.value / total) * 100)}%</b></li>)}</ul>
    </div>
  );
}

/** Schematic bubble map: approximate district centres, bubble size = listings, colour = price per sqm. */
export function BubbleMap({ region, points }: { region: Region; points: { city: string; district: string; count: number; avg_price_per_sqm: number }[] }) {
  const W = 480, H = 300;
  const placed = points.map((p) => { const c = coordOf(p.city, p.district); const xy = c && project(c[0], c[1], region, W, H); return xy ? { ...p, ...xy } : null; }).filter(Boolean) as (typeof points[number] & { x: number; y: number })[];
  if (!placed.length) return null;
  const maxC = Math.max(...placed.map((p) => p.count)), lo = Math.min(...placed.map((p) => p.avg_price_per_sqm)), hi = Math.max(...placed.map((p) => p.avg_price_per_sqm));
  const color = (v: number) => { const t = hi === lo ? 0.5 : (v - lo) / (hi - lo); return `hsl(${220 - t * 190}, 80%, ${52 - t * 6}%)`; };
  return (
    <figure className="map">
      <figcaption>{region.label}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`Map of ${region.label}`}>
        <rect x="0" y="0" width={W} height={H} rx="10" fill="#eef3fb" />
        {[1, 2, 3].map((i) => <line key={`h${i}`} x1="0" x2={W} y1={(H / 4) * i} y2={(H / 4) * i} className="grid" />)}
        {[1, 2, 3, 4, 5].map((i) => <line key={`v${i}`} y1="0" y2={H} x1={(W / 6) * i} x2={(W / 6) * i} className="grid" />)}
        {placed.map((p) => (<g key={p.district}><circle cx={p.x} cy={p.y} r={10 + (p.count / maxC) * 16} fill={color(p.avg_price_per_sqm)} opacity="0.82" stroke="#fff" strokeWidth="2"><title>{p.district}: {p.count} listings, {p.avg_price_per_sqm.toLocaleString()} EGP/sqm</title></circle>
          <text x={p.x} y={p.y + 4} textAnchor="middle" className="bubble-n">{p.count}</text>
          <text x={p.x} y={p.y + 30 + (p.count / maxC) * 8} textAnchor="middle" className="bubble-l">{p.district}</text></g>))}
      </svg>
    </figure>
  );
}
