// Vercel serverless entry: same Express app, no static serving (Vercel serves web/dist).
import { createApp } from '../server/src/app.js';
import { createStore } from '../server/src/store.js';
import { createModel } from '../server/src/model/index.js';
import { demoListings } from '../server/src/seedData.js';

const store = createStore();
const model = createModel();
const app = createApp({ store, model });
let ready;
function init() {
  ready ||= (async () => {
    await store.init();
    if (process.env.SEED_DEMO === '1' && (await store.stats()).listing_count === 0) await store.addListings(demoListings());
  })().catch((e) => { ready = undefined; throw e; });
  return ready;
}

export default async function handler(req, res) {
  try { await init(); } catch (e) { console.error(e); res.statusCode = 500; res.setHeader('content-type', 'application/json'); return res.end('{"error":"init_failed"}'); }
  return app(req, res);
}
