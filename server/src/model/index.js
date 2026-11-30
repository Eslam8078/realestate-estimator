/**
 * Model-service interface. The rest of the app only calls predict(features).
 *
 * The real trained model is the PRIMARY path: set MODEL_URL to the model
 * service endpoint (see model-service/ for a ready FastAPI template that loads
 * a pickle/joblib/ONNX file). The built-in STUB is only a fallback.
 *
 * Contract (what the model service must provide):
 *   POST {MODEL_URL}  body: features JSON (see server/src/schema.js featuresSchema)
 *   200 -> { "price": number, "low"?: number, "high"?: number, "model_version": string }
 *
 * If MODEL_URL is unset, or the remote service is down or answers badly, the
 * stub answers instead and the response is always labelled as the stub
 * (model_version starts with "stub"), so the UI can say honestly that the
 * number did not come from the trained model.
 */
import { predict as stub, MODEL_VERSION as STUB_VERSION } from './stub.js';

export function createModel(env = process.env) {
  const url = env.MODEL_URL;
  if (!url) return { name: 'stub', predict: stub };
  return {
    name: 'remote',
    async predict(features) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(new Error('model service timed out')), 15000);
      try {
        const headers = { 'content-type': 'application/json' };
        if (env.MODEL_API_KEY) headers.authorization = `Bearer ${env.MODEL_API_KEY}`;
        const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(features), signal: ac.signal });
        if (!res.ok) throw new Error(`model service returned ${res.status}`);
        const out = await res.json();
        if (typeof out.price !== 'number' || !Number.isFinite(out.price)) throw new Error('model service: bad "price"');
        return { price: out.price, low: out.low ?? null, high: out.high ?? null, model_version: String(out.model_version ?? 'remote') };
      } catch (e) {
        console.warn(`model service unreachable (${e.message}); answering with the labelled stub fallback`);
        const out = await stub(features);
        return { ...out, model_version: `${STUB_VERSION} fallback (model service unreachable)` };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
