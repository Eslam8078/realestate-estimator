/**
 * STUB MODEL. NOT A REAL ML MODEL.
 * A hand-written formula so the app works end to end before the data team
 * delivers the trained model. Numbers are illustrative only (EGP).
 * Replace by setting MODEL_URL (see model/index.js and README).
 */
const CITY_BASE = { cairo: 30000, giza: 24000, alexandria: 20000, 'new cairo': 38000 }; // EGP per sqm, made up
const TYPE_MULT = { apartment: 1, studio: 0.9, duplex: 1.15, townhouse: 1.25, villa: 1.5 };

export const MODEL_VERSION = 'stub-0.1 (NOT ML)';

export async function predict(f) {
  const base = CITY_BASE[f.city.toLowerCase()] ?? 18000;
  let perSqm = base * (TYPE_MULT[f.property_type] ?? 1);
  if (f.year_built) perSqm *= 1 - Math.min(0.3, Math.max(0, (new Date().getFullYear() - f.year_built) * 0.006));
  if (f.has_parking) perSqm *= 1.03;
  if (f.has_elevator) perSqm *= 1.02;
  if (f.has_garden) perSqm *= 1.06;
  if (f.has_pool) perSqm *= 1.08;
  perSqm *= 1 + Math.min(0.1, f.bedrooms * 0.01) + Math.min(0.05, f.bathrooms * 0.01);
  const price = Math.round((perSqm * f.area_sqm) / 1000) * 1000;
  return { price, low: Math.round(price * 0.88 / 1000) * 1000, high: Math.round(price * 1.12 / 1000) * 1000, model_version: MODEL_VERSION };
}
