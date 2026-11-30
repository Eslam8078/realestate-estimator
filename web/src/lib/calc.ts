/** Monthly mortgage payment (standard annuity formula). Illustrative only. */
export function monthlyPayment(price: number, downPct: number, annualRatePct: number, years: number): number {
  const principal = price * (1 - downPct / 100);
  const n = Math.round(years * 12);
  if (n <= 0 || principal <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

/** Where `value` sits between low and high, as 0..100 (clamped). */
export function rangePosition(value: number, low: number, high: number): number {
  if (high <= low) return 50;
  return Math.max(0, Math.min(100, ((value - low) / (high - low)) * 100));
}

/** Percentage difference of `a` versus `b` (a=110, b=100 -> 10). */
export function pctDiff(a: number, b: number): number {
  return b === 0 ? 0 : ((a - b) / b) * 100;
}

export function toCsv(cols: string[], rows: Record<string, unknown>[]): string {
  const cell = (v: unknown) => { const t = v == null ? '' : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n') + '\n';
}

export function downloadText(filename: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

/** Nice axis maximum: 37 -> 40, 1230 -> 1500. */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}
