import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { col, isDbError } from './db.mjs';
import {
  adminOverview, compareCompanies, enqueueRefresh, ipoComparison, listSectorIpos, listSectors, loadTaxonomy,
  recomputeEffective, reclassifyAll, refreshCompany, sectorDetail, METRICS,
} from './service.mjs';
import { batchStatus, batchState, runEod, runFundamentals, runUniverse } from './batch.mjs';

/* ---------- admin token: ADMIN_TOKEN env, else generated once and stored locally ---------- */
const TOKEN_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.data', 'admin-token.txt');
function adminToken() {
  if (process.env.ADMIN_TOKEN) return process.env.ADMIN_TOKEN;
  try { return fs.readFileSync(TOKEN_FILE, 'utf8').trim(); } catch { /* create below */ }
  const t = crypto.randomBytes(18).toString('base64url');
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
  fs.writeFileSync(TOKEN_FILE, t);
  return t;
}
export const ADMIN_TOKEN = adminToken();

const err = (status, message) => Object.assign(new Error(message), { status });
const handle = (fn) => async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const out = await fn(req, res);
    if (out === null) throw err(404, 'Not found');
    res.json(out);
  } catch (e) {
    const status = isDbError(e) ? 503 : e.status || 500;
    if (status >= 500) console.warn(`[sector ${req.method} ${req.path}]`, e.message);
    res.status(status).json({ error: isDbError(e) ? 'Database unavailable — is MongoDB running?' : e.message });
  }
};

const slug = (s) => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
const str = (v, max = 200) => (v == null || v === '' ? null : String(v).trim().slice(0, max));
const numOrNull = (v) => (v === '' || v == null ? null : Number.isFinite(+v) ? +v : (() => { throw err(400, `Not a number: ${v}`); })());
const TICKER = /^[A-Z0-9&-]{1,20}$/;
const ids = (q) => String(q || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8);

export function sectorRouter() {
  const r = express.Router();

  /* ================= public ================= */
  r.get('/sectors', handle(() => listSectors()));
  r.get('/sectors/:id', handle((req) => sectorDetail(req.params.id)));
  r.get('/sector-ipos', handle(() => listSectorIpos()));
  r.get('/sector-ipos/:id/compare', handle((req) => ipoComparison(req.params.id, ids(req.query.peers))));
  r.get('/companies/compare', handle(async (req) => {
    const list = ids(req.query.ids);
    if (list.length < 1) throw err(400, 'Pass ?ids=a,b');
    return compareCompanies(list);
  }));

  /* ================= admin ================= */
  const admin = express.Router();
  admin.use(express.json({ limit: '200kb' }));
  admin.use((req, res, next) => {
    const t = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const a = Buffer.from(t);
    const b = Buffer.from(ADMIN_TOKEN);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Invalid admin token' });
    next();
  });

  admin.get('/session', (_req, res) => res.json({ ok: true }));
  admin.get('/overview', handle(() => adminOverview()));

  // ---- batch jobs ----
  admin.get('/batch', handle(() => batchStatus()));
  const kick = (fn, label) => {
    if (batchState()) throw err(409, `A batch job is already running (${batchState().type})`);
    fn().catch((e) => console.warn(`[batch ${label}]`, e.message));
    return { started: label };
  };
  admin.post('/batch/eod', handle((req) => {
    const date = str(req.body?.date, 10);
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw err(400, 'Date must be YYYY-MM-DD');
    return kick(() => runEod(date || undefined), 'eod');
  }));
  admin.post('/batch/fundamentals', handle((req) => {
    const limit = Math.max(1, Math.min(5000, +(req.body?.limit || 200)));
    return kick(() => runFundamentals(limit), 'fundamentals');
  }));
  admin.post('/batch/universe', handle(() => kick(() => runUniverse(), 'universe')));

  // ---- sectors & sub-sectors ----
  admin.post('/sectors', handle(async (req) => {
    const b = req.body || {};
    const name = str(b.name, 80);
    if (!name) throw err(400, 'Name is required');
    const parentId = str(b.parentId);
    const sectors = await col('sectors');
    if (parentId && !(await sectors.findOne({ _id: parentId, parentId: null }))) throw err(400, 'Parent sector not found');
    const id = slug(b.id || name);
    if (await sectors.findOne({ _id: id })) throw err(409, `A sector with id "${id}" already exists`);
    const order = await sectors.countDocuments({ parentId: parentId ?? null });
    await sectors.insertOne({
      _id: id, name, description: str(b.description, 600) ?? '', icon: str(b.icon, 30) ?? 'grid', parentId: parentId ?? null,
      keywords: (b.keywords || []).map((k) => String(k).toLowerCase().trim()).filter(Boolean).slice(0, 40), order, createdAt: new Date(), updatedAt: new Date(),
    });
    return { id };
  }));
  admin.put('/sectors/:id', handle(async (req) => {
    const b = req.body || {};
    const set = { updatedAt: new Date() };
    if (b.name != null) set.name = str(b.name, 80) || (() => { throw err(400, 'Name cannot be empty'); })();
    if (b.description != null) set.description = str(b.description, 600) ?? '';
    if (b.icon != null) set.icon = str(b.icon, 30);
    if (b.keywords != null) set.keywords = b.keywords.map((k) => String(k).toLowerCase().trim()).filter(Boolean).slice(0, 40);
    const r2 = await (await col('sectors')).updateOne({ _id: req.params.id }, { $set: set });
    if (!r2.matchedCount) throw err(404, 'Sector not found');
    if (b.keywords != null) await reclassifyAll();
    return { ok: true };
  }));
  admin.delete('/sectors/:id', handle(async (req) => {
    const id = req.params.id;
    const used = (await (await col('companies')).countDocuments({ $or: [{ sectorId: id }, { subSectorId: id }] }))
      + (await (await col('ipos')).countDocuments({ $or: [{ 'admin.sectorId': id }, { 'admin.subSectorId': id }] }))
      + (await (await col('sectors')).countDocuments({ parentId: id }));
    if (used) throw err(409, 'Sector is in use — reassign its companies, IPOs and sub-sectors first');
    await (await col('sectors')).deleteOne({ _id: id });
    await reclassifyAll();
    return { ok: true };
  }));
  admin.post('/reclassify', handle(async () => { await reclassifyAll(); return { ok: true }; }));

  // ---- listed companies ----
  async function validateSector(sectorId, subSectorId) {
    const tax = await loadTaxonomy();
    const s = tax.byId.get(sectorId);
    if (!s || s.parentId) throw err(400, 'Select a valid sector');
    if (subSectorId) {
      const ss = tax.byId.get(subSectorId);
      if (!ss || ss.parentId !== sectorId) throw err(400, 'Sub-sector does not belong to the selected sector');
    }
  }
  admin.post('/companies', handle(async (req) => {
    const b = req.body || {};
    const ticker = String(b.ticker || '').toUpperCase().trim();
    const exchange = b.exchange === 'BSE' ? 'BSE' : 'NSE';
    if (!TICKER.test(ticker)) throw err(400, 'Ticker must be the official exchange symbol (A–Z, 0–9, & or -)');
    const name = str(b.name, 120);
    if (!name) throw err(400, 'Company name is required');
    await validateSector(b.sectorId, b.subSectorId);
    const companies = await col('companies');
    if (await companies.findOne({ exchange, ticker })) throw err(409, `${exchange}:${ticker} already exists`);
    const id = `c-${ticker.toLowerCase().replace(/[^a-z0-9]+/g, '-')}${exchange === 'BSE' ? '-bse' : ''}`;
    await companies.insertOne({ _id: id, name, ticker, exchange, sectorId: b.sectorId, subSectorId: b.subSectorId || null, logo: str(b.logo, 500), dataStatus: 'pending', createdAt: new Date(), updatedAt: new Date() });
    refreshCompany(id, { force: true }).catch((e) => console.warn('[admin refresh]', e.message));
    return { id };
  }));
  admin.put('/companies/:id', handle(async (req) => {
    const b = req.body || {};
    const companies = await col('companies');
    const c = await companies.findOne({ _id: req.params.id });
    if (!c) throw err(404, 'Company not found');
    const set = { updatedAt: new Date() };
    if (b.name != null) set.name = str(b.name, 120) || (() => { throw err(400, 'Name cannot be empty'); })();
    if (b.logo !== undefined) set.logo = str(b.logo, 500);
    if (b.sectorId != null || b.subSectorId !== undefined) {
      const sid = b.sectorId ?? c.sectorId;
      await validateSector(sid, b.subSectorId ?? null);
      set.sectorId = sid;
      set.subSectorId = b.subSectorId || null;
    }
    let tickerChanged = false;
    if (b.ticker != null || b.exchange != null) {
      const ticker = String(b.ticker ?? c.ticker).toUpperCase().trim();
      const exchange = (b.exchange ?? c.exchange) === 'BSE' ? 'BSE' : 'NSE';
      if (!TICKER.test(ticker)) throw err(400, 'Invalid ticker');
      if ((ticker !== c.ticker || exchange !== c.exchange) && (await companies.findOne({ exchange, ticker }))) throw err(409, `${exchange}:${ticker} already exists`);
      tickerChanged = ticker !== c.ticker || exchange !== c.exchange;
      Object.assign(set, { ticker, exchange });
      if (tickerChanged) Object.assign(set, { dataStatus: 'pending', lastUpdated: null });
    }
    await companies.updateOne({ _id: c._id }, { $set: set });
    if (tickerChanged) {
      await (await col('financials')).deleteMany({ entity: 'company', refId: c._id, origin: 'auto' });
      refreshCompany(c._id, { force: true }).catch(() => null);
    }
    return { ok: true };
  }));
  admin.delete('/companies/:id', handle(async (req) => {
    await (await col('companies')).deleteOne({ _id: req.params.id });
    await (await col('financials')).deleteMany({ entity: 'company', refId: req.params.id });
    await (await col('ipos')).updateMany({ peers: req.params.id }, { $pull: { peers: req.params.id } });
    return { ok: true };
  }));
  admin.post('/companies/:id/refresh', handle(async (req) => {
    const c = await refreshCompany(req.params.id, { force: true });
    return { ok: true, dataStatus: c.dataStatus };
  }));
  admin.post('/companies/refresh-all', handle(async () => {
    const all = await (await col('companies')).find({}, { projection: { _id: 1 } }).toArray();
    enqueueRefresh(all.map((c) => c._id));
    return { queued: all.length };
  }));

  // ---- IPOs ----
  const IPO_STATUS = ['upcoming', 'open', 'closed', 'listed'];
  admin.put('/ipos/:id', handle(async (req) => {
    const b = req.body || {};
    const ipos = await col('ipos');
    const d = await ipos.findOne({ _id: req.params.id });
    if (!d) throw err(404, 'IPO not found');
    const set = { updatedAt: new Date() };
    if (b.sectorId !== undefined) {
      if (b.sectorId) await validateSector(b.sectorId, b.subSectorId || null);
      set['admin.sectorId'] = b.sectorId || null;
      set['admin.subSectorId'] = b.sectorId ? (b.subSectorId || null) : null;
    }
    if (b.board !== undefined) set['admin.board'] = b.board === 'SME' || b.board === 'Mainboard' ? b.board : null;
    if (b.proposedSymbol !== undefined) {
      const s = b.proposedSymbol ? String(b.proposedSymbol).toUpperCase().trim() : null;
      if (s && !TICKER.test(s)) throw err(400, 'Proposed symbol must be the officially announced exchange symbol');
      set['admin.proposedSymbol'] = s;
    }
    if (b.logo !== undefined) set['admin.logo'] = str(b.logo, 500);
    if (b.peers !== undefined) {
      const list = (b.peers || []).map(String).slice(0, 20);
      const found = await (await col('companies')).countDocuments({ _id: { $in: list } });
      if (found !== list.length) throw err(400, 'Unknown peer company');
      set.peers = list;
    }
    if (d.source === 'manual' && b.feed) Object.assign(set, manualFeed(b.feed, 'feed.'));
    const next = structuredClone(d);
    for (const [k, v] of Object.entries(set)) {
      const parts = k.split('.');
      let o = next;
      while (parts.length > 1) { const p = parts.shift(); o[p] ??= {}; o = o[p]; }
      o[parts[0]] = v;
    }
    if (b.published !== undefined) set.published = !!b.published;
    const willPublish = b.published !== undefined ? !!b.published : d.published;
    const sectorAfter = next.admin?.sectorId ?? next.auto?.sectorId;
    if (willPublish && !sectorAfter) throw err(400, 'A sector is required before this IPO can be published');
    await ipos.updateOne({ _id: d._id }, { $set: set });
    await recomputeEffective(d._id);
    return { ok: true };
  }));

  function manualFeed(f, prefix = '') {
    const status = IPO_STATUS.includes(f.status) ? f.status : 'upcoming';
    const out = {
      name: str(f.name, 120), companyName: str(f.companyName, 160), board: f.board === 'SME' ? 'SME' : 'Mainboard',
      exchange: str(f.exchange, 20) ?? 'NSE, BSE', status, issuePrice: numOrNull(f.issuePrice), priceBand: str(f.priceBand, 40),
      issueSizeCr: numOrNull(f.issueSizeCr), lot: numOrNull(f.lot), openDate: str(f.openDate, 10), closeDate: str(f.closeDate, 10),
      listingDate: str(f.listingDate, 10), industry: str(f.industry, 80), symbol: null, gmp: null, gmpPct: null, sourceUrl: str(f.sourceUrl, 500),
    };
    if (!out.name) throw err(400, 'IPO name is required');
    return prefix ? Object.fromEntries(Object.entries(out).map(([k, v]) => [prefix + k, v])) : out;
  }

  admin.post('/ipos', handle(async (req) => {
    const b = req.body || {};
    const feed = manualFeed(b.feed || {});
    if (b.sectorId) await validateSector(b.sectorId, b.subSectorId || null);
    if (b.published && !b.sectorId) throw err(400, 'A sector is required before this IPO can be published');
    const sym = b.proposedSymbol ? String(b.proposedSymbol).toUpperCase().trim() : null;
    if (sym && !TICKER.test(sym)) throw err(400, 'Invalid proposed symbol');
    const id = `m-${crypto.randomBytes(5).toString('hex')}`;
    await (await col('ipos')).insertOne({
      _id: id, source: 'manual', feed, auto: null,
      admin: { sectorId: b.sectorId || null, subSectorId: b.subSectorId || null, board: feed.board, proposedSymbol: sym },
      peers: [], published: !!b.published, createdAt: new Date(), updatedAt: new Date(),
    });
    await recomputeEffective(id);
    return { id };
  }));
  admin.delete('/ipos/:id', handle(async (req) => {
    const d = await (await col('ipos')).findOne({ _id: req.params.id });
    if (!d) throw err(404, 'IPO not found');
    if (d.source !== 'manual') throw err(400, 'IPOs from the live feed cannot be deleted — unpublish instead');
    await (await col('ipos')).deleteOne({ _id: d._id });
    await (await col('financials')).deleteMany({ entity: 'ipo', refId: d._id });
    return { ok: true };
  }));

  // ---- financial records (independent of company/IPO records) ----
  admin.get('/financials/:entity/:refId', handle(async (req) => {
    if (!['company', 'ipo'].includes(req.params.entity)) throw err(400, 'Bad entity');
    return (await col('financials')).find({ entity: req.params.entity, refId: req.params.refId }).sort({ periodEnd: -1 }).toArray();
  }));
  admin.put('/financials/:entity/:refId', handle(async (req) => {
    const { entity, refId } = req.params;
    if (!['company', 'ipo'].includes(entity)) throw err(400, 'Bad entity');
    const b = req.body || {};
    const source = str(b.source, 200);
    if (!source) throw err(400, 'A data source is required for every financial record');
    const periodEnd = str(b.periodEnd, 10);
    if (!periodEnd || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) throw err(400, 'Period end date (YYYY-MM-DD) is required');
    const annual = b.annual !== false;
    const fy = +periodEnd.slice(0, 4) + (+periodEnd.slice(5, 7) > 3 ? 1 : 0);
    const period = str(b.period, 30) || (annual && periodEnd.slice(5) === '03-31' ? `FY${fy}` : `P-${periodEnd}`);
    const metrics = {};
    for (const k of [...METRICS, 'epsPost', 'promoterHoldingPost']) if (b.metrics?.[k] !== undefined && b.metrics[k] !== '') metrics[k] = numOrNull(b.metrics[k]);
    await (await col('financials')).updateOne(
      { entity, refId, period, origin: 'admin' },
      { $set: {
        periodLabel: str(b.periodLabel, 80) || (period.startsWith('FY') ? period : `Period ended ${periodEnd}`), periodEnd, annual,
        statement: str(b.statement, 60) || 'As entered', metrics, notes: b.notes || {}, source, sourceUrl: str(b.sourceUrl, 500),
        fetchedAt: new Date(), updatedAt: new Date(),
      } },
      { upsert: true },
    );
    return { ok: true, period };
  }));
  admin.delete('/financials/:entity/:refId/:period', handle(async (req) => {
    await (await col('financials')).deleteOne({ entity: req.params.entity, refId: req.params.refId, period: req.params.period, origin: 'admin' });
    return { ok: true };
  }));

  r.use('/admin', admin);
  return r;
}
