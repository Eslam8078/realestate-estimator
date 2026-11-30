export const egp = (n: number | null | undefined) => (n == null ? '-' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n) + ' EGP');
export const pricePerSqm = (price: number, area: number) => Math.round(price / area);
export function toQuery(o: Record<string, string | number | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}
