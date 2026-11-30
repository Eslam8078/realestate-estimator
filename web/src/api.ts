export interface Listing { id: number; title: string; city: string; district: string; property_type: string; area_sqm: number; bedrooms: number; bathrooms: number; asking_price: number; has_parking?: boolean; has_elevator?: boolean; has_garden?: boolean; has_pool?: boolean; year_built?: number | null; source?: string; price_per_sqm?: number }
export interface Estimate { id: number; price: number; low: number | null; high: number | null; model_version: string; is_stub: boolean; comparables: Listing[] }
export interface HistoryRow { id: number; input: Record<string, unknown>; predicted_price: number; low: number | null; high: number | null; model_version: string; created_at: string }
export interface Stats { listing_count: number; estimate_count: number; by_city: { city: string; count: number; avg_price_per_sqm: number }[] }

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
