/**
 * Model-service interface. The rest of the app only calls predict(features).
 *
 * Contract (what the data scientist must provide):
 *   POST {MODEL_URL}  body: features JSON (see server/src/schema.js featuresSchema)
 *   200 -> { "price": number, "low"?: number, "high"?: number, "model_version": string }
 *
 * If MODEL_URL is unset, the built-in STUB is used.
 */
import { predict as stub } from './stub.js';

export function createModel(env = process.env) {
  const url = env.MODEL_URL;
  if (!url) return { name: 'stub', predict: stub };
  return {
    name: 'remote',
    async predict(features) {
      const headers = { 'content-type': 'application/json' };
      if (env.MODEL_API_KEY) headers.authorization = `Bearer ${env.MODEL_API_KEY}`;
      const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(features), signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`model service returned ${res.status}`);
      const out = await res.json();
      if (typeof out.price !== 'number' || !Number.isFinite(out.price)) throw new Error('model service: bad "price"');
      return { price: out.price, low: out.low ?? null, high: out.high ?? null, model_version: String(out.model_version ?? 'remote') };
    },
  };
}
