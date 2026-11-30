import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { createApp } from './app.js';
import { createStore } from './store.js';
import { createModel } from './model/index.js';
import { demoListings } from './seedData.js';

const store = createStore();
await store.init();
if (process.env.SEED_DEMO === '1' && (await store.stats()).listing_count === 0) await store.addListings(demoListings());
const model = createModel();
const dist = fileURLToPath(new URL('../../web/dist', import.meta.url));
const app = createApp({ store, model, staticDir: existsSync(dist) ? dist : undefined });
const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API on :${port} (model: ${model.name}, db: ${process.env.DATABASE_URL ? 'postgres' : 'memory'})`));
