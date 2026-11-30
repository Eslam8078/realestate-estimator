# Real Estate Price Estimator

Full-stack app: describe a property (location, type, size, rooms, features) and get a predicted price, plus a listings browser, comparison, estimate history, a stats dashboard and an admin area for importing datasets.

**Stack:** React 18 + TypeScript + Vite, Node/Express API, Zod validation, Postgres (Supabase) via `pg`.

**Live demo:** https://realestate-estimator.vercel.app (listings are synthetic demo data)

![Dashboard](docs/screenshots/dashboard.png)
![Listings](docs/screenshots/listings.png)

> ## IMPORTANT: the price model is a STUB
> `server/src/model/stub.js` is a hand-written formula with made-up per-city prices. It is **not machine learning** and its numbers are **not real market estimates**. The UI shows a yellow "placeholder" warning while the stub is active.
> Everything else (API, database, dashboard, ingest) is real and tested. Only the model and the real dataset are waiting for the data team.

## Features
- **Estimate**: form -> predicted price, low/high range, 5 comparable listings, saved to history.
- **Listings**: filters (city, district, type, price range, bedrooms), sorting.
- **Compare**: side by side, 2 to 4 listings, with price per sqm.
- **History**: every estimate with the model version that produced it.
- **Dashboard**: listing/estimate counts, average price per sqm by city.
- **Admin** (token protected): CSV/JSON dataset import with per-row validation report, add/delete listings.

## Plugging in the real model (for the data team)
The app only calls one function, `predict(features)` in `server/src/model/index.js`. To swap the stub, expose the trained model as an HTTP endpoint and set two env vars. No code change.

```
MODEL_URL=https://your-model-host/predict
MODEL_API_KEY=optional-bearer-token
```
Request (POST, JSON), fields defined in `server/src/schema.js`:
```json
{"city":"Cairo","district":"Maadi","property_type":"apartment","area_sqm":120,"bedrooms":3,"bathrooms":2,"floor":4,"year_built":2012,"has_parking":true,"has_elevator":true,"has_garden":false,"has_pool":false,"description":""}
```
Response (200, JSON): `{"price": 4200000, "low": 3900000, "high": 4500000, "model_version": "xgb-2026-01"}`; `low` and `high` are optional.
If the model service fails, the API returns 502 and the UI shows the error. See `docs/example-model-service.py`.
If the model needs different input features, edit `featuresSchema` and the form in `web/src/App.tsx`.

## Loading the real dataset
Admin tab, or `POST /api/admin/ingest` with header `x-admin-token`:
```
curl -X POST $URL/api/admin/ingest -H "x-admin-token: $ADMIN_TOKEN" -H "content-type: application/json" \
  -d "$(jq -Rs '{csv: .}' dataset.csv)"
```
Required columns: `title, city, district, property_type, area_sqm, bedrooms, bathrooms, asking_price`. Optional: `floor, year_built, has_parking, has_elevator, has_garden, has_pool, description`. Property types: apartment, villa, duplex, studio, townhouse. Example: `docs/sample-dataset.csv`. Valid rows are inserted; bad rows come back in the report.

## Run locally
```
npm install
cp .env.example .env   # optional; without DATABASE_URL an in-memory store is used
npm run build
SEED_DEMO=1 ADMIN_TOKEN=dev npm start      # http://localhost:4000
npm test
```
Dev mode: `npm run dev:server` and `npm run dev:web` (Vite proxies `/api` to port 4000).

## Database (Supabase)
Create a free Supabase project. Use the **Transaction pooler** connection (IPv4, needed on Vercel/serverless) and set either `DATABASE_URL` (full string) or the standard `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` variables. Tables are created on server start from `db/schema.sql`. Seeded demo listings (`SEED_DEMO=1`) are **synthetic random data**, not real listings.

## Deploy (free, no card)
- **Vercel**: import the repo. `vercel.json` builds the SPA (`web/dist`) and `api/index.js` runs the Express app as a serverless function. Env vars: `DATABASE_URL` (Supabase), `ADMIN_TOKEN`, `SEED_DEMO=1`, optional `MODEL_URL`. Without `DATABASE_URL` the in-memory store resets on every cold start, so data is not kept.
- **Docker**: `Dockerfile` serves API and frontend from one container, for any container host.

## Tests
11 API tests (node:test: validation, model swap contract, 502 handling, filters, compare, admin auth, CSV ingest) and 3 web tests (vitest). CI runs both and the build.
The Postgres store has the same interface as the in-memory store used in tests, but is not covered by automated tests against a live database.

## Layout
```
server/src/app.js        routes          server/src/model/   stub + remote adapter
server/src/store.js      memory + pg     server/src/csv.js   CSV parser
db/schema.sql            tables          web/src/App.tsx     all screens
```
MIT license.
