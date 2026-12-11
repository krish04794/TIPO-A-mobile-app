// Daily batch processing (all times IST):
//   universe      weekly  — sync every NSE-listed company (mainboard + SME) from NSE's official lists
//   eod           daily   — after close, load NSE's bhavcopy (official closing prices for every stock) and
//                           recompute market cap, P/E and P/B for every company from that close
//   fundamentals  nightly — refresh reported financials for the stalest companies (each about weekly),
//                           and fetch never-seen companies first (classifying them into sectors)
// Every run is logged in the `batch_runs` collection and shown in the admin portal.
import os from 'node:os';
import { col } from './db.mjs';
import { fetchBhavcopy, fetchEquityList } from './providers/nse.mjs';
import { FUND_TTL, marketOp, refreshCompany } from './service.mjs';

const IST = 5.5 * 3600_000;
const EOD_START_MIN = 18 * 60 + 15; // NSE usually publishes the bhavcopy ~6 PM IST
const EOD_GIVE_UP_MIN = 23 * 60 + 45; // still nothing by then → treat as a market holiday
const FUND_PER_NIGHT = +(process.env.FUNDAMENTALS_PER_NIGHT || 600);
const FUND_DELAY_MS = 2500; // polite spacing between company page requests
const PRICE_HISTORY_DAYS = 800;

const istNow = () => new Date(Date.now() + IST);
const istDate = (d = istNow()) => d.toISOString().slice(0, 10);
const istMinutes = (d = istNow()) => d.getUTCHours() * 60 + d.getUTCMinutes();
const isWeekday = (iso) => { const g = new Date(`${iso}T00:00:00Z`).getUTCDay(); return g > 0 && g < 6; };
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- run log + lock ---------------- */

const OWNER = `${os.hostname()}:${process.pid}`;
let current = null; // { type, runId }

async function startRun(type, params = {}) {
  if (current) throw Object.assign(new Error(`Another batch job is running (${current.type})`), { status: 409 });
  const runs = await col('batch_runs');
  // cross-process guard: a run with a fresh heartbeat in the last 3 minutes blocks a new one
  const live = await runs.findOne({ status: 'running', heartbeat: { $gt: new Date(Date.now() - 180_000) } });
  if (live && live.owner !== OWNER) throw Object.assign(new Error(`Batch job ${live.type} is running in another process`), { status: 409 });
  const doc = { type, params, status: 'running', owner: OWNER, startedAt: new Date(), heartbeat: new Date(), stats: {}, log: [] };
  const { insertedId } = await runs.insertOne(doc);
  current = { type, runId: insertedId };
  return insertedId;
}

async function beat(runId, stats, line) {
  const update = { $set: { heartbeat: new Date(), ...(stats ? { stats } : {}) } };
  if (line) update.$push = { log: { $each: [`${new Date().toISOString().slice(11, 19)} ${line}`], $slice: -60 } };
  await (await col('batch_runs')).updateOne({ _id: runId }, update);
}

async function finishRun(runId, status, stats, error) {
  await (await col('batch_runs')).updateOne({ _id: runId }, { $set: { status, stats, error: error ?? null, finishedAt: new Date(), heartbeat: new Date() } });
  current = null;
}

export const batchState = () => current;

/* ---------------- universe ---------------- */

export async function runUniverse() {
  const runId = await startRun('universe');
  const stats = { listed: 0, added: 0, updated: 0, delisted: 0 };
  try {
    const rows = await fetchEquityList();
    stats.listed = rows.length;
    const companies = await col('companies');
    const existing = new Map((await companies.find({ exchange: 'NSE' }, { projection: { ticker: 1, isin: 1 } }).toArray()).map((c) => [c.ticker, c]));
    const ops = [];
    const seen = new Set();
    for (const r of rows) {
      seen.add(r.ticker);
      const set = { isin: r.isin, series: r.series, board: r.board, listedOn: r.listedOn, nseName: r.name, listed: true, updatedAt: new Date() };
      if (existing.has(r.ticker)) {
        ops.push({ updateOne: { filter: { exchange: 'NSE', ticker: r.ticker }, update: { $set: set } } });
        stats.updated++;
      } else {
        ops.push({ insertOne: { document: {
          _id: `c-${r.ticker.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name: r.name, ticker: r.ticker, exchange: 'NSE',
          sectorId: null, subSectorId: null, logo: null, dataStatus: 'pending', createdAt: new Date(), ...set,
        } } });
        stats.added++;
      }
    }
    // companies no longer on NSE's lists (delisted / suspended / renamed symbol)
    for (const [t] of existing) if (!seen.has(t)) { ops.push({ updateOne: { filter: { exchange: 'NSE', ticker: t }, update: { $set: { listed: false, updatedAt: new Date() } } } }); stats.delisted++; }
    for (let i = 0; i < ops.length; i += 500) await companies.bulkWrite(ops.slice(i, i + 500), { ordered: false });
    await finishRun(runId, 'success', stats);
    return stats;
  } catch (e) {
    await finishRun(runId, 'failed', stats, e.message);
    throw e;
  }
}

/* ---------------- end-of-day prices ---------------- */

/** Load one trading day's bhavcopy and reprice every company from it. Returns 'success' | 'not_published'. */
export async function runEod(dateIso = istDate()) {
  const runId = await startRun('eod', { date: dateIso });
  const stats = { date: dateIso, rows: 0, companiesPriced: 0, valuationsUpdated: 0 };
  try {
    const rows = await fetchBhavcopy(dateIso);
    if (!rows) {
      await finishRun(runId, 'not_published', stats);
      return 'not_published';
    }
    stats.rows = rows.length;
    const prices = await col('prices');
    const pOps = rows.map((r) => ({ replaceOne: { filter: { _id: `${r.symbol}|${r.date}` }, replacement: { _id: `${r.symbol}|${r.date}`, ...r, loadedAt: new Date() }, upsert: true } }));
    for (let i = 0; i < pOps.length; i += 1000) await prices.bulkWrite(pOps.slice(i, i + 1000), { ordered: false });
    await beat(runId, stats, `stored ${rows.length} closing prices`);

    // one close per symbol (prefer the equity series a company normally trades in)
    const bySymbol = new Map();
    for (const r of rows) if (!bySymbol.has(r.symbol) || r.series === 'EQ' || r.series === 'SM') bySymbol.set(r.symbol, r);

    const companies = await col('companies');
    const fins = await col('financials');
    const list = await companies.find({ exchange: 'NSE' }).toArray();
    const cOps = [];
    const fOps = [];
    for (const c of list) {
      const r = bySymbol.get(c.ticker);
      if (!r) continue;
      // never move a company's close backwards (e.g. when back-filling an older date)
      if (c.lastClose?.date && c.lastClose.date > r.date) continue;
      const lastClose = { price: r.close, prevClose: r.prevClose, changePct: r.prevClose ? Math.round(((r.close - r.prevClose) / r.prevClose) * 10000) / 100 : null, date: r.date, volume: r.volume, series: r.series };
      const merged = { ...c, lastClose };
      const op = marketOp(merged);
      if (op) { fOps.push(op); stats.valuationsUpdated++; }
      const mc = op?.updateOne.update.$set.metrics.marketCap;
      cOps.push({ updateOne: { filter: { _id: c._id }, update: { $set: { lastClose, ...(mc != null ? { marketCap: mc } : {}), updatedAt: new Date() } } } });
      stats.companiesPriced++;
    }
    for (let i = 0; i < cOps.length; i += 500) await companies.bulkWrite(cOps.slice(i, i + 500), { ordered: false });
    for (let i = 0; i < fOps.length; i += 500) await fins.bulkWrite(fOps.slice(i, i + 500), { ordered: false });
    await prices.deleteMany({ date: { $lt: addDays(dateIso, -PRICE_HISTORY_DAYS) } });
    await finishRun(runId, 'success', stats);
    console.log(`[batch] EOD ${dateIso}: ${stats.companiesPriced} companies repriced from NSE close`);
    return 'success';
  } catch (e) {
    await finishRun(runId, 'failed', stats, e.message);
    throw e;
  }
}

/* ---------------- fundamentals ---------------- */

/** Refresh reported financials: never-fetched companies first, then the stalest (older than a week). */
export async function runFundamentals(limit = FUND_PER_NIGHT) {
  const runId = await startRun('fundamentals', { limit });
  const stats = { planned: 0, refreshed: 0, notFound: 0, failed: 0, classified: 0 };
  try {
    const companies = await col('companies');
    const cut = new Date(Date.now() - FUND_TTL);
    const base = { listed: { $ne: false }, dataStatus: { $ne: 'not_found' } };
    // priority: 1) fetched before the valuation basis existed, 2) never fetched, 3) stalest (older than a week)
    const noBasis = await companies.find({ ...base, dataStatus: 'ok', 'basis.sharesOut': { $exists: false } }).limit(limit).toArray();
    const fresh = noBasis.length < limit ? await companies.find({ ...base, lastUpdated: { $exists: false } }).limit(limit - noBasis.length).toArray() : [];
    const stale = noBasis.length + fresh.length < limit
      ? await companies.find({ ...base, lastUpdated: { $lt: cut } }).sort({ lastUpdated: 1 }).limit(limit - noBasis.length - fresh.length).toArray()
      : [];
    const todo = [...noBasis, ...fresh, ...stale];
    stats.planned = todo.length;
    for (const [i, c] of todo.entries()) {
      try {
        const out = await refreshCompany(c._id, { force: true });
        if (out.dataStatus === 'not_found') stats.notFound++;
        else stats.refreshed++;
        if (!c.sectorId && out.sectorId) stats.classified++;
      } catch (e) {
        stats.failed++;
        if (stats.failed > 25 && stats.failed > stats.refreshed) throw new Error(`Too many failures, stopping early (last: ${e.message})`);
      }
      if (i % 20 === 0) await beat(runId, stats, `${i + 1}/${todo.length} · ${c.ticker}`);
      await sleep(FUND_DELAY_MS);
    }
    await finishRun(runId, 'success', stats);
    return stats;
  } catch (e) {
    await finishRun(runId, 'failed', stats, e.message);
    throw e;
  }
}

/* ---------------- scheduler ---------------- */

async function lastRun(type, filter = {}) {
  return (await col('batch_runs')).findOne({ type, ...filter }, { sort: { startedAt: -1 } });
}

async function eodDone(dateIso) {
  return !!(await (await col('batch_runs')).findOne({ type: 'eod', 'params.date': dateIso, status: { $in: ['success', 'holiday'] } }));
}

async function markHoliday(dateIso) {
  await (await col('batch_runs')).insertOne({ type: 'eod', params: { date: dateIso }, status: 'holiday', owner: OWNER, startedAt: new Date(), finishedAt: new Date(), stats: { date: dateIso }, log: ['No bhavcopy published — market holiday or no trading'] });
}

async function tick() {
  if (current) return;
  const today = istDate();
  const mins = istMinutes();

  // 1. weekly universe sync (also on first start)
  const u = await lastRun('universe', { status: 'success' });
  if (!u || Date.now() - u.startedAt.getTime() > 7 * 86_400_000) {
    await runUniverse().catch((e) => console.warn('[batch] universe:', e.message));
    return;
  }

  // 2. catch up on missed trading days (last 7 days, oldest first)
  for (let k = 7; k >= 1; k--) {
    const d = addDays(today, -k);
    if (!isWeekday(d) || (await eodDone(d))) continue;
    const r = await runEod(d).catch((e) => { console.warn(`[batch] EOD ${d}:`, e.message); return 'failed'; });
    if (r === 'not_published') await markHoliday(d); // a past weekday with no file was a holiday
    return;
  }

  // 3. today's close, once NSE has published it
  if (isWeekday(today) && mins >= EOD_START_MIN && !(await eodDone(today))) {
    const r = await runEod(today).catch((e) => { console.warn('[batch] EOD:', e.message); return 'failed'; });
    if (r === 'not_published' && mins >= EOD_GIVE_UP_MIN) await markHoliday(today);
    if (r === 'success') setTimeout(() => runFundamentals().catch((e) => console.warn('[batch] fundamentals:', e.message)), 5_000);
    return;
  }

  // 4. initial back-fill: companies never fetched are filled outside market hours in chunks
  const neverFetched = await (await col('companies')).countDocuments({ listed: { $ne: false }, dataStatus: { $ne: 'not_found' }, lastUpdated: { $exists: false } });
  const marketHours = isWeekday(today) && mins >= 9 * 60 && mins <= 15 * 60 + 45;
  if (neverFetched > 0 && !marketHours) {
    await runFundamentals(Math.min(200, neverFetched)).catch((e) => console.warn('[batch] backfill:', e.message));
  }
}

export function startBatchScheduler() {
  const loop = async () => {
    try {
      // clear stale locks left by a crashed process
      await (await col('batch_runs')).updateMany({ status: 'running', heartbeat: { $lt: new Date(Date.now() - 15 * 60_000) } }, { $set: { status: 'failed', error: 'Interrupted (server stopped)', finishedAt: new Date() } });
      await tick();
    } catch (e) {
      console.warn('[batch] scheduler:', e.message);
    }
  };
  setTimeout(loop, 30_000);
  setInterval(loop, 5 * 60_000);
}

/* ---------------- admin status ---------------- */

export async function batchStatus() {
  const runs = await (await col('batch_runs')).find({}, { projection: { log: { $slice: -12 } } }).sort({ startedAt: -1 }).limit(40).toArray();
  const companies = await col('companies');
  const [total, listed, classified, withFundamentals, notFound, stale, latestClose] = await Promise.all([
    companies.countDocuments({ exchange: 'NSE' }),
    companies.countDocuments({ listed: { $ne: false } }),
    companies.countDocuments({ listed: { $ne: false }, sectorId: { $ne: null } }),
    companies.countDocuments({ dataStatus: 'ok' }),
    companies.countDocuments({ dataStatus: 'not_found' }),
    companies.countDocuments({ dataStatus: 'ok', lastUpdated: { $lt: new Date(Date.now() - FUND_TTL) } }),
    companies.find({ 'lastClose.date': { $exists: true } }).sort({ 'lastClose.date': -1 }).limit(1).project({ lastClose: 1 }).toArray(),
  ]);
  const closeDate = latestClose[0]?.lastClose?.date ?? null;
  const pricedAtLatest = closeDate ? await companies.countDocuments({ 'lastClose.date': closeDate }) : 0;
  return {
    now: { istDate: istDate(), istTime: istNow().toISOString().slice(11, 16) },
    schedule: { eodAfter: '18:15 IST (retries every 5 min until NSE publishes; holiday if none by 23:45)', fundamentalsPerNight: FUND_PER_NIGHT, fundamentalsMaxAgeDays: FUND_TTL / 86_400_000 },
    running: current,
    coverage: { total, listed, classified, unclassified: listed - classified, withFundamentals, notFound, staleFundamentals: stale, latestCloseDate: closeDate, pricedAtLatestClose: pricedAtLatest },
    runs,
  };
}
