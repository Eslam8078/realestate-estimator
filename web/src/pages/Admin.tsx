import { useEffect, useState } from 'react';
import { api, type Listing } from '../api';
import { useFetch } from '../hooks';
import { Badge, Card, ErrorBox } from '../components/ui';
import { egp } from '../lib/format';
import { downloadText } from '../lib/calc';

const TEMPLATE = 'title,city,district,property_type,area_sqm,bedrooms,bathrooms,floor,year_built,has_parking,has_elevator,asking_price,listed_on,company\n"Bright flat, Maadi",Cairo,Maadi,apartment,120,3,2,4,2012,true,true,4200000,2026-11-01,"Real Developer Co"\n';

export function Admin() {
  const [token, setToken] = useState(sessionStorage.getItem('admin') ?? '');
  const [authed, setAuthed] = useState(false);
  const [csv, setCsv] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const { data: rows, reload } = useFetch(() => api<Listing[]>('/listings?limit=30'));

  async function signIn(t: string) {
    setErr(''); setBusy(true);
    try { await api('/admin/ping', { token: t }); sessionStorage.setItem('admin', t); setAuthed(true); }
    catch (x) { setErr((x as Error).message); setAuthed(false); } finally { setBusy(false); }
  }
  useEffect(() => { if (token) signIn(token); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function ingest() {
    setErr(''); setMsg(''); setBusy(true);
    try {
      const r = await api<{ received: number; inserted: number; rejected: number; errors: { row: number; problems: string[] }[] }>('/admin/ingest', { method: 'POST', token, body: { csv } });
      setMsg(`Received ${r.received}. Inserted ${r.inserted}. Rejected ${r.rejected}.` + r.errors.slice(0, 5).map((x) => ` Row ${x.row}: ${x.problems.join(', ')}.`).join(''));
      if (r.inserted) setCsv('');
      reload();
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }
  async function del(id: number) { try { await api(`/admin/listings/${id}`, { method: 'DELETE', token }); reload(); } catch (x) { setErr((x as Error).message); } }
  async function reseed() {
    if (!confirm('Replace the demo dataset with a fresh synthetic one? Real ingested data is kept.')) return;
    setErr(''); setMsg('');
    try { const r = await api<{ demo_listings: number; demo_companies: number }>('/admin/reseed-demo', { method: 'POST', token }); setMsg(`Demo data regenerated: ${r.demo_listings} listings across ${r.demo_companies} demo companies.`); reload(); }
    catch (x) { setErr((x as Error).message); }
  }
  async function file(f?: File) { if (f) setCsv(await f.text()); }

  if (!authed) return (
    <Card title="Sign in">
      <form className="form" onSubmit={(e) => { e.preventDefault(); signIn(token); }}>
        <label>Admin token<input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="ADMIN_TOKEN of the server" /></label>
        <button className="btn" disabled={!token || busy}>{busy ? 'Checking...' : 'Sign in'}</button>
        {err && <ErrorBox message={err} />}
        <p className="muted small">This console is a separate app from the public site. Every action requires the server admin token.</p>
      </form>
    </Card>
  );

  return (
    <div className="stack">
      <Card title="Import dataset" right={<button className="btn ghost" onClick={() => downloadText('listings-template.csv', TEMPLATE)}>Download CSV template</button>}>
        <div className="form">
          <label>CSV file<input type="file" accept=".csv,text/csv" onChange={(e) => file(e.target.files?.[0])} /></label>
          <label>...or paste CSV<textarea rows={6} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="title,city,district,property_type,area_sqm,bedrooms,bathrooms,asking_price" /></label>
          <p className="muted small">Required columns: title, city, district, property_type (apartment, villa, duplex, studio, townhouse), area_sqm, bedrooms, bathrooms, asking_price. Optional: floor, year_built, has_parking, has_elevator, has_garden, has_pool, description, listed_on (YYYY-MM-DD), company (developer/seller name). Good rows are added, bad rows are reported. CSV import is optional: it only feeds the listings display, not the price model.</p>
          <button className="btn" onClick={ingest} disabled={!csv || busy}>{busy ? 'Importing...' : 'Import'}</button>
          {msg && <p className="okmsg">{msg}</p>}{err && <ErrorBox message={err} />}
        </div>
      </Card>
      <Card title="Demo data" right={<button className="btn ghost" onClick={reseed}>Regenerate demo dataset</button>}>
        <p className="muted small">Demo listings and demo companies are synthetic and always marked as demo in the app. Regenerating replaces them and keeps all real ingested data.</p>
      </Card>
      <Card title="Latest listings">
        <div className="tablewrap"><table className="rt"><tbody>{(rows ?? []).map((l) => (
          <tr key={l.id}><td data-label="Title">{l.title}{l.company_name && <> <Badge tone={l.company_is_demo ? 'amber' : 'blue'}>{l.company_name}{l.company_is_demo ? ' (demo)' : ''}</Badge></>}</td><td data-label="Source"><Badge tone="gray">{l.source}</Badge></td><td data-label="Price">{egp(l.asking_price)}</td><td className="acts"><button className="btn ghost danger" onClick={() => del(l.id)}>Delete</button></td></tr>))}</tbody></table></div>
      </Card>
    </div>
  );
}
