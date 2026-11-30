export interface Listing { id: number; title: string; city: string; district: string; property_type: string; area_sqm: number; bedrooms: number; bathrooms: number; asking_price: number; listed_on?: string; year_built?: number | null; source?: string; price_per_sqm?: number; company_name?: string | null; company_is_demo?: boolean | null }
export interface Company { id: number; name: string; is_demo: boolean; listings: number; min_price_per_sqm: number; avg_price_per_sqm: number }
export interface Estimate { id: number; price: number; low: number | null; high: number | null; model_version: string; is_stub: boolean; comparables: Listing[]; offers: (Listing & { price_per_sqm: number })[] }
export interface HistoryRow { id: number; input: Record<string, unknown>; predicted_price: number; low: number | null; high: number | null; model_version: string; created_at: string }
export interface Stats {
  listing_count: number; estimate_count: number; median_price: number; avg_price_per_sqm: number;
  by_city: { city: string; count: number; avg_price_per_sqm: number }[];
  by_type: { type: string; count: number; avg_price: number }[];
  by_district: { city: string; district: string; count: number; avg_price_per_sqm: number }[];
  by_company: { name: string; is_demo: boolean; count: number; avg_price_per_sqm: number; min_price_per_sqm: number }[];
  price_histogram: { from: number; to: number; count: number }[];
  trend: { month: string; count: number; avg_price_per_sqm: number }[];
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: opts.method ?? 'GET',
    headers: { 'content-type': 'application/json', ...(opts.token ? { 'x-admin-token': opts.token } : {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.details && data.details.join('; ')) || data.message || data.error || `HTTP ${res.status}`);
  return data as T;
}
