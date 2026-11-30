import { useEffect, useState } from 'react';
import { api } from './api';
import { Dashboard } from './pages/Dashboard';
import { EstimateForm } from './pages/Estimate';
import { Listings } from './pages/Listings';
import { Compare } from './pages/Compare';
import { History } from './pages/History';

// The admin console is a SEPARATE app at /admin (own bundle, token sign-in).
// It is deliberately not linked from this public interface.
const TABS: [string, string][] = [['dashboard', 'Dashboard'], ['estimate', 'Estimate'], ['listings', 'Listings'], ['compare', 'Compare'], ['history', 'History']];

export function App() {
  const initial = location.hash.slice(1);
  const [tab, setTab] = useState(TABS.some(([k]) => k === initial) ? initial : 'dashboard');
  const [picked, setPicked] = useState<number[]>([]);
  const [stub, setStub] = useState(false);
  useEffect(() => { location.hash = tab; window.scrollTo(0, 0); }, [tab]);
  useEffect(() => { api<{ model: string }>('/health').then((h) => setStub(h.model === 'stub')).catch(() => {}); }, []);
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 4 ? [...p, id] : p));
  return (
    <div className="app">
      {stub && <div className="banner">Demo mode: prices come from a placeholder formula, not a trained model. Listings are synthetic sample data.</div>}
      <header className="top">
        <div className="brand"><span className="logo" aria-hidden>▲</span><h1>Estimator<small>Real estate prices</small></h1></div>
        <nav aria-label="Main">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{l}{k === 'compare' && picked.length ? <em>{picked.length}</em> : null}</button>)}</nav>
      </header>
      <main>
        <h2 className="page-title">{TABS.find(([k]) => k === tab)?.[1]}</h2>
        {tab === 'dashboard' && <Dashboard />}
        {tab === 'estimate' && <EstimateForm />}
        {tab === 'listings' && <Listings picked={picked} toggle={toggle} goCompare={() => setTab('compare')} />}
        {tab === 'compare' && <Compare ids={picked} go={setTab} />}
        {tab === 'history' && <History go={setTab} />}
      </main>
      <footer>Real Estate Price Estimator · <a href="https://github.com/Eslam8078/realestate-estimator">source on GitHub</a></footer>
    </div>
  );
}
