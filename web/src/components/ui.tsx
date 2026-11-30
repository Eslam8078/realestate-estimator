import type { ReactNode } from 'react';

export const Skeleton = ({ h = 120 }: { h?: number }) => <div className="skeleton" style={{ height: h }} aria-busy="true" aria-label="Loading" />;

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return <div className="empty"><div className="empty-icon" aria-hidden>🏠</div><h3>{title}</h3>{hint && <p>{hint}</p>}{action}</div>;
}

export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="errbox" role="alert"><b>Something went wrong.</b> <span>{message}</span>{retry && <button className="btn ghost" onClick={retry}>Try again</button>}</div>;
}

export const Card = ({ title, children, right, className = '' }: { title?: string; children: ReactNode; right?: ReactNode; className?: string }) => (
  <section className={`card ${className}`}>{(title || right) && <header className="card-h"><h2>{title}</h2>{right}</header>}{children}</section>
);

export const Kpi = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <div className="kpi"><span className="kpi-l">{label}</span><b className="kpi-v">{value}</b>{sub && <span className="kpi-s">{sub}</span>}</div>
);

export const Badge = ({ children, tone = 'blue' }: { children: ReactNode; tone?: 'blue' | 'amber' | 'green' | 'gray' }) => <span className={`badge ${tone}`}>{children}</span>;
