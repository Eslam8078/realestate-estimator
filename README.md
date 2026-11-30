# Real Estate Price Estimator

Full-stack app: describe a property (location, type, size, rooms, features) and get a predicted price, see which developer/seller offers the best price for similar specs, and explore the market on a stats dashboard with a listings browser, side-by-side comparison and estimate history.

**Stack:** React 18 + TypeScript + Vite, Node/Express API, Zod validation, Postgres (Supabase) via `pg`.

**Live demo:** https://realestate-estimator.vercel.app (listings and companies are synthetic demo data)

![Dashboard](docs/screenshots/dashboard.png)
![Estimate with best company offers](docs/screenshots/estimate.png)
![Listings](docs/screenshots/listings.png)
![Compare](docs/screenshots/compare.png)

> ## IMPORTANT: honest data policy
> - The built-in price model (`server/src/model/stub.js`) is a hand-written placeholder formula. It is **not machine learning** and its numbers are **not real market estimates**. The app says so on every screen where it answers (yellow "placeholder" warning). It only exists until the real trained model is connected via `MODEL_URL` (below).
> - All seeded listings and companies are **synthetic demo data**. Demo companies have obviously fake names and are flagged in the database (`is_demo`) and labelled "Demo" in the UI. They are not real developers.

## Features
- **Estimate**: property form -> predicted price with low/high range, position vs the local market average, mortgage calculator, and the estimate saved to history with the model version that produced it.
- **Best offers from companies**: with every estimate, the companies/developers with similar listings (same city + type) ranked by cheapest asking price per sqm, with a "Best price" badge.
- **Companies**: `GET /api/companies` aggregates listings, min/avg price per sqm per company; the dashboard charts average price per sqm by company.
- **Dashboard**: KPIs (listings, median price, avg price/sqm, estimates), monthly price-per-sqm trend, asking-price distribution, averages by city, listings by type, averages by company, and a schematic bubble map of districts (bubble = listings, colour = price/sqm).
- **Listings**: filters (city, district, type, price range, bedrooms), sorting, saved favourites (browser localStorage), CSV export, loading skeletons and empty states.
- **Compare**: 2 to 4 listings side by side with charts, "best value" badge (lowest price per sqm).
- **History**: every estimate, exportable to CSV.
- **Responsive**: phone layout (tables become cards, charts stack) down to 390px — see `docs/screenshots/phone-*.png`.

## Admin console (separate app)
Admin is deliberately **not** part of the public app. It is built as its own bundle (`web/admin.html`) and served at **`/admin`**. The public app has no link to it. It has its own sign-in: every action requires the server `ADMIN_TOKEN` (sent as `x-admin-token`, checked with a timing-safe compare).

It provides:
- **Dataset import** (CSV paste or file, or JSON rows) with a per-row validation report. Optional `company` column attaches the listing to a developer/seller (created on the fly, flagged as real, not demo).
- **Listing management** (add/delete).
- **Regenerate demo data** (`POST /api/admin/reseed-demo`): replaces the synthetic demo listings/companies with a fresh set while keeping all real ingested data.

## Plugging in the real model (primary path)
The backend never contains the ML model; it calls an HTTP model service. `model-service/` is a ready **FastAPI template** that loads a pickle/joblib or ONNX file and exposes the required endpoint — see `model-service/README.md`.

```
MODEL_URL=https://your-model-host/predict     # point at the model service
MODEL_API_KEY=optional-bearer-token           # must match the service's API_KEY, if set
```
Request (POST, JSON), fields defined in `server/src/schema.js`:
```json
{"city":"Cairo","district":"Maadi","property_type":"apartment","area_sqm":120,"bedrooms":3,"bathrooms":2,"floor":4,"year_built":2012,"has_parking":true,"has_elevator":true,"has_garden":false,"has_pool":false,"description":""}
```
Response (200, JSON): `{"price": 4200000, "low": 3900000, "high": 4500000, "model_version": "xgb-2026-01"}` (`low`/`high` optional).
If `MODEL_URL` is unset, or the service is down or answers badly, the labelled stub answers instead and the UI shows the placeholder warning — a number never pretends to come from the trained model. If the model needs different input features, edit `featuresSchema` and the form in `web/src/pages/Estimate.tsx`.

## Loading the real dataset (optional, listings display only)
The CSV/JSON ingest only feeds the listings browser, dashboard and company offers — the price model does not learn from it. Admin console, or:
```
curl -X POST $URL/api/admin/ingest -H "x-admin-token: $ADMIN_TOKEN" -H "content-type: application/json" \
  -d "$(jq -Rs '{csv: .}' dataset.csv)"
```
Required columns: `title, city, district, property_type, area_sqm, bedrooms, bathrooms, asking_price`. Optional: `floor, year_built, has_parking, has_elevator, has_garden, has_pool, description, listed_on (YYYY-MM-DD), company`. Property types: apartment, villa, duplex, studio, townhouse. Example: `docs/sample-dataset.csv`. Valid rows are inserted; bad rows come back in the report.

## API
| Route | Description |
| --- | --- |
| `POST /api/estimate` | Predict price. Returns price, range, model version, comparables, best company offers. |
| `GET /api/estimates` | Estimate history (latest 50). |
| `GET /api/listings` | Listings with filters (`city, district, property_type, min_price, max_price, min_bedrooms, min_area, sort, limit`). |
| `GET /api/compare?ids=1,2` | 2-4 listings with price per sqm. |
| `GET /api/companies` | Companies with listings count and min/avg price per sqm, cheapest first. |
| `GET /api/stats` | Dashboard aggregates (by city/type/district/company, histogram, monthly trend). |
| `GET /api/export/listings.csv` | CSV export, honours the same filters. |
| `GET /api/export/estimates.csv` | CSV export of estimate history. |
| `GET /api/health` | Store ping + which model is active (`stub` or `remote`). |
| `POST /api/admin/ingest` | Admin. Dataset import (`{csv}` or `{rows}`). |
| `POST /api/admin/listings` / `DELETE /api/admin/listings/:id` | Admin. Manage listings. |
| `GET /api/admin/ping` | Admin. Token check used by the console sign-in. |
| `POST /api/admin/reseed-demo` | Admin. Regenerate synthetic demo data, keep real data. |

## Run locally
```
npm install
npm run build
SEED_DEMO=1 ADMIN_TOKEN=dev npm start      # http://localhost:4000 (admin console: /admin)
npm test                                   # server (node --test) + web (vitest)
```
Dev mode: `npm run dev:server` and `npm run dev:web` (Vite proxies `/api` to port 4000; the admin console is at `http://localhost:5173/admin.html`).
Without `DATABASE_URL`/`PGHOST` an in-memory store is used (tests, quick dev).

## Database (Supabase)
Create a free Supabase project. Use the **Transaction pooler** connection (IPv4, needed on Vercel/serverless) and set either `DATABASE_URL` (full string) or the standard `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` variables. Tables (listings, estimates, companies) are created/migrated on server start from `db/schema.sql`.

## Deploy (free, no card)
1. Import the repo in Vercel. `vercel.json` builds the web app (`web/dist`) and maps `/api/*` to the serverless function in `api/index.js`; `/admin` serves the separate admin console.
2. Set env vars: the Supabase `PG*` variables (or `DATABASE_URL`), `ADMIN_TOKEN`, `SEED_DEMO=1` for the synthetic demo dataset, and later `MODEL_URL` (+ `MODEL_API_KEY`) for the real model.

## Tests
- `server/`: 17 tests — estimate flow, validation, remote-model contract + stub fallback, filters, compare, admin auth, ingest, companies, best offers, reseed, stats, CSV export.
- `web/`: 13 tests — formatting, CSV, mortgage maths, ranges, chart helpers.
