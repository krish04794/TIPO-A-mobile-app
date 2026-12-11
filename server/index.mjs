import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getCatalogue, getDetail, startScheduler } from './investorgain.mjs';
import { getCandles, lastGoodDaily, resolveTicker } from './yahoo.mjs';
import { sectorRouter, ADMIN_TOKEN } from './sector/routes.mjs';
import { seed, syncIpos } from './sector/service.mjs';
import { startBatchScheduler } from './sector/batch.mjs';

const app = express();
const PORT = +(process.env.PORT || 8787);
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const handle = (fn) => async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await fn(req, res));
  } catch (e) {
    console.warn(`[${req.path}]`, e.message);
    res.status(e.status || 502).json({ error: e.message });
  }
};

// The mobile app (Expo) calls the API from another origin / device. Public routes are read-only;
// admin routes additionally require the admin bearer token.
app.use('/api', (req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));

app.get('/api/ipos', handle(() => getCatalogue()));

app.get('/api/ipos/:id', handle(async (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw Object.assign(new Error('Bad id'), { status: 400 });
  const d = await getDetail(id);
  if (!d) throw Object.assign(new Error('IPO not found'), { status: 404 });
  d.yahooTicker = d.status === 'listed' ? await resolveTicker(d).catch(() => null) : null;
  return d;
}));

app.get('/api/candles/:ticker', handle(async (req) => {
  const { interval = '1d', from = '2000-01-01' } = req.query;
  try {
    return await getCandles(req.params.ticker, String(interval), String(from));
  } catch (e) {
    const fallback = interval === '1d' && lastGoodDaily(req.params.ticker);
    if (fallback) return { ...fallback, stale: true };
    throw e;
  }
}));

app.use('/api', sectorRouter());

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(DIST, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`Tipo API on http://localhost:${PORT}`);
  startScheduler();
  initSectorModule();
});

/** Sector Analysis: seed taxonomy, keep IPO classification in sync with the feed, fill financials in the background. */
async function initSectorModule() {
  try {
    await seed();
    console.log(`[sector] MongoDB ready · admin portal token: ${ADMIN_TOKEN}`);
  } catch (e) {
    console.warn('[sector] MongoDB unavailable — Sector Analysis disabled until it is reachable:', e.message);
    setTimeout(initSectorModule, 60_000);
    return;
  }
  const sync = () => syncIpos().then((n) => console.log(`[sector] synced ${n} IPOs`)).catch((e) => console.warn('[sector] sync failed:', e.message));
  setTimeout(sync, 15_000); // after the GMP scheduler has warmed IPO details
  setInterval(sync, 10 * 60_000);
  startBatchScheduler(); // daily after-close prices, weekly financials, universe sync
}
