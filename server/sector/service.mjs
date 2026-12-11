// Sector Analysis service: seeding, IPO classification + sync, financial refresh, and API payloads.
import { col } from './db.mjs';
import { SECTORS, COMPANIES } from './taxonomy.mjs';
import { fetchCompany, SOURCE as SCREENER } from './providers/screener.mjs';
import { SOURCE as NSE_SOURCE } from './providers/nse.mjs';
import { getCatalogue } from '../investorgain.mjs';
import { cacheGet } from '../store.mjs';

export const FUND_TTL = 7 * 24 * 3600_000; // reported financials: refreshed weekly by the nightly batch
const RHP_SOURCE = 'IPO prospectus (RHP) via investorgain.com';
const now = () => new Date();

/* ============================================================
   Seeding (insert-only: never overwrites admin edits)
   ============================================================ */

export async function seed() {
  const sectors = await col('sectors');
  const companies = await col('companies');
  const ops = [];
  SECTORS.forEach((s, i) => {
    ops.push({ updateOne: { filter: { _id: s.id }, update: { $setOnInsert: { name: s.name, description: s.description, icon: s.icon, parentId: null, keywords: s.keywords, order: i, createdAt: now(), updatedAt: now() } }, upsert: true } });
    s.subs.forEach(([id, name, kw], j) => {
      ops.push({ updateOne: { filter: { _id: id }, update: { $setOnInsert: { name, description: '', icon: s.icon, parentId: s.id, keywords: kw, order: j, createdAt: now(), updatedAt: now() } }, upsert: true } });
    });
  });
  await sectors.bulkWrite(ops);
  const cops = [];
  for (const [sectorId, list] of Object.entries(COMPANIES)) {
    for (const [ticker, name, subSectorId] of list) {
      cops.push({ updateOne: {
        filter: { exchange: 'NSE', ticker },
        update: { $setOnInsert: { _id: `c-${ticker.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, ticker, exchange: 'NSE', sectorId, subSectorId, logo: null, dataStatus: 'pending', createdAt: now(), updatedAt: now() } },
        upsert: true,
      } });
    }
  }
  await companies.bulkWrite(cops);
}

/* ============================================================
   IPO classification
   ============================================================ */

async function loadTaxonomy() {
  const all = await (await col('sectors')).find().sort({ order: 1 }).toArray();
  const top = all.filter((s) => !s.parentId);
  const subs = all.filter((s) => s.parentId);
  return { all, top, subs, byId: new Map(all.map((s) => [s._id, s])) };
}

/** Match an NSE industry label (e.g. "Iron & Steel") to a sector + sub-sector using DB keywords. */
export function classify(label, tax) {
  if (!label) return null;
  const l = label.toLowerCase();
  // the most specific (longest) matching keyword wins, so "edible oil" beats "oil"; ties prefer a sub-sector
  let best = null;
  const consider = (s, isSub) => {
    for (const k of s.keywords || []) {
      const kw = String(k).toLowerCase();
      if (!kw || !l.includes(kw)) continue;
      const score = kw.length * 2 + (isSub ? 1 : 0);
      if (!best || score > best.score) best = { score, kw, s, isSub };
    }
  };
  tax.subs.forEach((s) => consider(s, true));
  tax.top.forEach((s) => consider(s, false));
  if (!best) return null;
  return best.isSub
    ? { sectorId: best.s.parentId, subSectorId: best.s._id, matchedOn: label, keyword: best.kw }
    : { sectorId: best.s._id, subSectorId: null, matchedOn: label, keyword: best.kw };
}

/** Effective (displayed) values: admin overrides win over feed/auto values. */
function effective(doc) {
  const a = doc.admin || {};
  const f = doc.feed || {};
  const sectorId = a.sectorId ?? doc.auto?.sectorId ?? null;
  return {
    sectorId,
    subSectorId: a.sectorId ? (a.subSectorId ?? null) : (a.subSectorId ?? doc.auto?.subSectorId ?? null),
    board: a.board ?? f.board ?? null,
    proposedSymbol: a.proposedSymbol ?? f.symbol ?? null,
    symbolSource: a.proposedSymbol ? 'admin' : f.symbol ? 'exchange' : null,
    classifiedBy: a.sectorId ? 'admin' : doc.auto?.sectorId ? 'auto' : null,
  };
}

/** Upsert IPOs from the live feed (pre-listing + listed in last 30 days) and their prospectus financials. */
export async function syncIpos() {
  const cat = await getCatalogue();
  const tax = await loadTaxonomy();
  const ipos = await col('ipos');
  const fins = await col('financials');
  const recentCut = Date.now() - 30 * 86400_000;
  const wanted = cat.ipos.filter((i) => i.status !== 'listed' || (i.listingDate && Date.parse(i.listingDate) > recentCut));

  for (const i of wanted) {
    const d = cacheGet(`detail.${i.id}`);
    const feed = {
      name: i.name,
      companyName: d?.companyName ?? null,
      board: i.sme ? 'SME' : 'Mainboard',
      exchange: i.board === 'BSE SME' ? 'BSE' : i.board === 'NSE SME' ? 'NSE' : (d?.listingAt || 'NSE, BSE'),
      status: i.status,
      issuePrice: i.issuePrice ?? d?.priceHigh ?? null,
      priceBand: d?.priceLow && d?.priceHigh ? `${d.priceLow}–${d.priceHigh}` : null,
      issueSizeCr: i.sizeCr ?? d?.sizeCr ?? null,
      lot: i.lot ?? d?.lot ?? null,
      openDate: i.openDate ?? d?.openDate ?? null,
      closeDate: i.closeDate ?? d?.closeDate ?? null,
      listingDate: i.listingDate ?? d?.listingDate ?? null,
      gmp: i.gmp ?? null,
      gmpPct: i.gmpPct ?? null,
      industry: d?.sector ?? null, // NSE industry label from the feed
      symbol: d?.symbol || i.symbol || null, // only when officially announced
      sourceUrl: i.sourceUrl,
    };
    const prev = await ipos.findOne({ _id: String(i.id) });
    const auto = classify(feed.industry, tax);
    const doc = { ...(prev || {}), _id: String(i.id), source: 'feed', feed, auto };
    const eff = effective(doc);
    await ipos.updateOne(
      { _id: String(i.id) },
      { $set: { source: 'feed', feed, auto, effective: eff, updatedAt: now() }, $setOnInsert: { admin: {}, peers: [], published: true, createdAt: now() } },
      { upsert: true },
    );
    if (d?.rhp) await storeRhpFinancials(String(i.id), { ...d, sourceUrl: i.sourceUrl }, fins);
  }
  return wanted.length;
}

async function storeRhpFinancials(ipoId, d, fins) {
  const { kpi, issue, financials: f } = d.rhp;
  const docs = [];
  if (f) {
    f.periods.forEach((p, k) => {
      if (!p) return;
      const ti = f.totalIncome[k];
      const prevIdx = f.periods.findIndex((q, m) => m > k && q?.annual);
      const prevTi = p.annual && prevIdx >= 0 ? f.totalIncome[prevIdx] : null;
      const nw = f.netWorth[k];
      const metrics = {
        revenue: ti,
        revenueGrowth: ti != null && prevTi ? +(((ti - prevTi) / Math.abs(prevTi)) * 100).toFixed(1) : null,
        pat: f.pat[k],
        npm: ti && f.pat[k] != null ? +((f.pat[k] / ti) * 100).toFixed(1) : null,
        opm: ti && f.ebitda[k] != null ? +((f.ebitda[k] / ti) * 100).toFixed(1) : null,
        debtToEquity: nw && f.borrowing[k] != null ? +(f.borrowing[k] / nw).toFixed(2) : null,
      };
      const notes = {
        revenue: 'Total income (restated)',
        revenueGrowth: 'Derived: total income vs previous FY',
        npm: 'Derived: PAT ÷ total income',
        opm: 'Derived: EBITDA ÷ total income',
        debtToEquity: 'Derived: total borrowing ÷ net worth',
      };
      // KPIs reported in the RHP for the same FY take precedence over derived ratios
      if (kpi?.asOf && kpi.asOf === p.periodEnd) {
        Object.assign(metrics, {
          eps: kpi.eps, roe: kpi.roe ?? kpi.ronw, roce: kpi.roce,
          ...(kpi.debtToEquity != null ? { debtToEquity: kpi.debtToEquity } : {}),
          ...(kpi.patMargin != null ? { npm: kpi.patMargin } : {}),
          ...(kpi.ebitdaMargin != null ? { opm: kpi.ebitdaMargin } : {}),
        });
        Object.assign(notes, {
          eps: 'Pre-issue EPS (RHP KPI)',
          roe: kpi.roe != null ? 'RHP KPI' : 'RoNW (RHP KPI)',
          roce: 'RHP KPI',
          ...(kpi.debtToEquity != null ? { debtToEquity: 'RHP KPI' } : {}),
          ...(kpi.patMargin != null ? { npm: 'PAT margin (RHP KPI)' } : {}),
          ...(kpi.ebitdaMargin != null ? { opm: 'EBITDA margin (RHP KPI)' } : {}),
        });
      }
      docs.push({ period: p.period, periodLabel: p.label, periodEnd: p.periodEnd, annual: p.annual, statement: f.statement, metrics, notes });
    });
  }
  // Issue valuation at the upper price band — kept separate from market valuations of listed peers
  if (issue && (issue.pe != null || issue.pb != null || issue.marketCap != null)) {
    docs.push({
      period: 'ISSUE',
      periodLabel: 'At upper price band (issue valuation)',
      periodEnd: d.listingDate || d.closeDate || null,
      annual: false,
      statement: 'Issue terms',
      metrics: { pe: issue.pe, pb: issue.pb, marketCap: issue.marketCap, epsPost: kpi?.epsPost ?? null },
      notes: { pe: 'Issue P/E at upper band on pre-issue EPS', pb: 'Issue P/BV at upper band', marketCap: 'Post-issue market cap at upper band', epsPost: 'Post-issue EPS (RHP)' },
    });
  }
  if (d.promoterPre != null || d.promoterPost != null) {
    docs.push({
      period: 'OWNERSHIP',
      periodLabel: 'Shareholding per RHP (pre → post issue)',
      periodEnd: d.listingDate || null,
      annual: false,
      statement: 'Issue terms',
      metrics: { promoterHolding: d.promoterPre ?? null, promoterHoldingPost: d.promoterPost ?? null },
      notes: { promoterHolding: 'Pre-issue promoter holding', promoterHoldingPost: 'Post-issue promoter holding' },
    });
  }
  for (const x of docs) {
    await fins.updateOne(
      { entity: 'ipo', refId: ipoId, period: x.period, origin: 'auto' },
      { $set: { ...x, source: RHP_SOURCE, sourceUrl: d.sourceUrl, fetchedAt: now(), updatedAt: now() } },
      { upsert: true },
    );
  }
  if (d.rhp.peers) await (await col('ipos')).updateOne({ _id: ipoId }, { $set: { rhpPeers: d.rhp.peers } });
}

/* ============================================================
   Listed-company financials
   ============================================================ */

const inflight = new Map();

/** Fetch reported financials + per-share basis for one company; classify it if it has no sector yet. */
export async function refreshCompany(companyId, { force = false } = {}) {
  if (inflight.has(companyId)) return inflight.get(companyId);
  const p = (async () => {
    const companies = await col('companies');
    const c = await companies.findOne({ _id: companyId });
    if (!c) throw Object.assign(new Error('Company not found'), { status: 404 });
    if (!force && c.lastUpdated && Date.now() - c.lastUpdated.getTime() < FUND_TTL) return c;
    const data = await fetchCompany(c.ticker);
    if (data.notFound) {
      await companies.updateOne({ _id: companyId }, { $set: { dataStatus: 'not_found', lastUpdated: now(), updatedAt: now() } });
      return { ...c, dataStatus: 'not_found' };
    }
    const fins = await col('financials');
    for (const y of data.years) {
      await fins.updateOne(
        { entity: 'company', refId: companyId, period: y.period, origin: 'auto' },
        { $set: { periodLabel: y.label, periodEnd: y.periodEnd, annual: true, statement: data.statement, metrics: y.metrics, notes: y.notes, source: SCREENER, sourceUrl: data.url, fetchedAt: now(), updatedAt: now() } },
        { upsert: true },
      );
    }
    const s = data.snapshot;
    const upd = {
      dataStatus: 'ok', screenerName: data.name, statement: data.statement, isBank: data.isBank, sourceUrl: data.url,
      industries: data.industries,
      basis: { ...data.basis, asOf: now(), source: SCREENER },
      promoterHolding: s.promoterHolding != null ? { value: s.promoterHolding, period: s.promoterPeriod } : null,
      screenerPrice: s.price != null ? { price: s.price, at: now() } : null,
      lastUpdated: now(), updatedAt: now(),
    };
    // new companies from the NSE list get their sector from NSE's industry classification
    if (!c.sectorId && data.industries.length) {
      const tax = await loadTaxonomy();
      const basic = data.industries[data.industries.length - 1];
      const hit = classify(basic, tax) || classify(data.industries[0], tax);
      if (hit) Object.assign(upd, { sectorId: hit.sectorId, subSectorId: hit.subSectorId, classification: { by: 'auto', matchedOn: basic, keyword: hit.keyword, at: now() } });
    }
    await companies.updateOne({ _id: companyId }, { $set: upd });
    const merged = { ...c, ...upd };
    await (await col('financials')).bulkWrite([marketOp(merged)].filter(Boolean));
    return merged;
  })().finally(() => inflight.delete(companyId));
  inflight.set(companyId, p);
  return p;
}

const r2 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);
const fmtDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * Valuation record for a listed company, priced at the latest official NSE close (bhavcopy).
 * Falls back to the price shown on the Screener page (clearly labelled) until the first close is loaded.
 */
export function marketOp(c) {
  const b = c.basis || {};
  let price;
  let date;
  let source;
  let label;
  if (c.lastClose?.price != null) {
    price = c.lastClose.price;
    date = c.lastClose.date;
    source = NSE_SOURCE;
    label = `NSE close · ${fmtDay(date)}`;
  } else if (c.screenerPrice?.price != null) {
    price = c.screenerPrice.price;
    date = new Date(c.screenerPrice.at).toISOString().slice(0, 10);
    source = SCREENER;
    label = `Price as of ${fmtDay(date)} (pending first NSE close)`;
  } else return null;
  const metrics = {
    price,
    marketCap: b.sharesOut ? r2((price * b.sharesOut) / 1e7) : null,
    pe: b.epsTtm > 0 ? r2(price / b.epsTtm) : null,
    pb: b.bookValuePerShare > 0 ? r2(price / b.bookValuePerShare) : null,
    promoterHolding: c.promoterHolding?.value ?? null,
  };
  const notes = {
    price: 'Closing price',
    marketCap: 'Close × shares outstanding',
    pe: b.epsTtm > 0 ? `Close ÷ ${b.epsBasis ?? 'latest'} EPS (₹${b.epsTtm})` : b.epsTtm != null ? 'Not meaningful: zero or negative earnings' : 'EPS not available',
    pb: b.bookValuePerShare > 0 ? `Close ÷ book value per share (₹${b.bookValuePerShare})` : 'Book value not available',
    promoterHolding: c.promoterHolding?.period ? `Shareholding as of ${c.promoterHolding.period}` : 'No promoter holding reported',
  };
  return {
    updateOne: {
      filter: { entity: 'company', refId: c._id, period: 'MARKET', origin: 'auto' },
      update: { $set: { periodLabel: label, periodEnd: date, annual: false, statement: c.statement ?? null, metrics, notes, source, sourceUrl: source === SCREENER ? c.sourceUrl ?? null : null, fetchedAt: now(), updatedAt: now() } },
      upsert: true,
    },
  };
}

/** Refresh companies that have never been fetched, one at a time, politely spaced (on-demand path). */
let queue = [];
let draining = false;
export function enqueueRefresh(ids) {
  for (const id of ids) if (!queue.includes(id)) queue.push(id);
  if (draining) return;
  draining = true;
  (async () => {
    while (queue.length) {
      const id = queue.shift();
      try {
        const c = await (await col('companies')).findOne({ _id: id });
        if (c && c.dataStatus !== 'not_found' && !c.lastUpdated) {
          await refreshCompany(id);
          await new Promise((r) => setTimeout(r, 2500));
        }
      } catch (e) {
        console.warn(`[financials ${id}]`, e.message);
      }
    }
    draining = false;
  })();
}

/* ============================================================
   Payload builders
   ============================================================ */

export const METRICS = ['marketCap', 'revenue', 'revenueGrowth', 'pat', 'eps', 'pe', 'pb', 'roe', 'roce', 'debtToEquity', 'opm', 'npm', 'promoterHolding'];

/** Latest value of each metric with its period, basis and source. Admin-entered records win for the same period. */
async function metricsFor(entity, refIds) {
  const fins = await col('financials');
  const rows = await fins.find({ entity, refId: { $in: refIds } }).toArray();
  const out = new Map();
  for (const id of refIds) {
    const mine = rows.filter((r) => r.refId === id);
    const byPeriod = new Map();
    for (const r of mine) {
      const cur = byPeriod.get(r.period);
      if (!cur || r.origin === 'admin') byPeriod.set(r.period, r);
    }
    const docs = [...byPeriod.values()];
    const annual = docs.filter((r) => r.annual).sort((a, b) => String(b.periodEnd).localeCompare(String(a.periodEnd)));
    const special = docs.filter((r) => !r.annual && ['MARKET', 'ISSUE', 'OWNERSHIP'].includes(r.period));
    const m = {};
    const put = (key, r, basis) => {
      const v = r.metrics?.[key];
      if (v == null || m[key]) return;
      m[key] = { value: v, period: r.periodLabel, periodEnd: r.periodEnd, basis, note: r.notes?.[key] ?? null, source: r.source, sourceUrl: r.sourceUrl ?? null, statement: r.statement, origin: r.origin };
    };
    for (const r of special) {
      const basis = r.period === 'MARKET' ? 'market' : r.period === 'OWNERSHIP' ? 'ownership' : 'issue';
      for (const k of ['marketCap', 'pe', 'pb', 'promoterHolding', 'promoterHoldingPost', 'epsPost', 'price']) put(k, r, basis);
    }
    for (const r of annual) for (const k of METRICS) put(k, r, 'reported');
    // half-year figures only fill gaps, never replace a full year
    for (const r of docs.filter((x) => !x.annual && x.period.startsWith('P-'))) for (const k of METRICS) put(k, r, 'interim');
    out.set(id, { metrics: m, history: annual.map((r) => ({ period: r.periodLabel, periodEnd: r.periodEnd, revenue: r.metrics.revenue ?? null, pat: r.metrics.pat ?? null })) });
  }
  return out;
}

const companyCard = (c, fm, tax) => ({
  id: c._id,
  name: c.screenerName || c.name,
  ticker: c.ticker,
  exchange: c.exchange,
  sectorId: c.sectorId,
  sectorName: tax.byId.get(c.sectorId)?.name ?? null,
  subSectorId: c.subSectorId,
  subSectorName: tax.byId.get(c.subSectorId)?.name ?? null,
  logo: c.logo || null,
  dataStatus: c.dataStatus,
  isBank: !!c.isBank,
  statement: c.statement ?? null,
  lastUpdated: c.lastUpdated ?? null,
  metrics: fm?.metrics ?? {},
  history: fm?.history ?? [],
});

function ipoCard(doc, tax) {
  const f = doc.feed || {};
  const e = doc.effective || effective(doc);
  return {
    id: doc._id,
    source: doc.source,
    name: f.name,
    companyName: f.companyName,
    board: e.board,
    exchange: f.exchange,
    status: f.status,
    issuePrice: f.issuePrice,
    priceBand: f.priceBand,
    issueSizeCr: f.issueSizeCr,
    lot: f.lot,
    openDate: f.openDate,
    closeDate: f.closeDate,
    listingDate: f.listingDate,
    gmp: f.gmp ?? null,
    gmpPct: f.gmpPct ?? null,
    industry: f.industry,
    sectorId: e.sectorId,
    sectorName: tax.byId.get(e.sectorId)?.name ?? null,
    subSectorId: e.subSectorId,
    subSectorName: tax.byId.get(e.subSectorId)?.name ?? null,
    classifiedBy: e.classifiedBy,
    symbol: e.proposedSymbol,
    symbolSource: e.symbolSource,
    logo: doc.admin?.logo ?? null,
    sourceUrl: f.sourceUrl ?? null,
  };
}

export async function listSectors() {
  const tax = await loadTaxonomy();
  const companies = await (await col('companies')).aggregate([{ $match: { dataStatus: { $ne: 'not_found' }, listed: { $ne: false }, sectorId: { $ne: null } } }, { $group: { _id: { s: '$sectorId', ss: '$subSectorId' }, n: { $sum: 1 } } }]).toArray();
  const ipos = await (await col('ipos')).aggregate([{ $match: { published: true, 'feed.status': { $ne: 'listed' } } }, { $group: { _id: '$effective.sectorId', n: { $sum: 1 } } }]).toArray();
  const count = (s, ss) => companies.filter((x) => x._id.s === s && (ss === undefined || x._id.ss === ss)).reduce((a, x) => a + x.n, 0);
  return tax.top.map((s) => ({
    id: s._id, name: s.name, description: s.description, icon: s.icon, keywords: s.keywords,
    companyCount: count(s._id),
    ipoCount: ipos.find((x) => x._id === s._id)?.n ?? 0,
    subSectors: tax.subs.filter((x) => x.parentId === s._id).map((x) => ({ id: x._id, name: x.name, keywords: x.keywords, companyCount: count(s._id, x._id) })),
  }));
}

export async function sectorDetail(id) {
  const tax = await loadTaxonomy();
  const s = tax.byId.get(id);
  if (!s || s.parentId) return null;
  const companies = await (await col('companies')).find({ sectorId: id, dataStatus: { $ne: 'not_found' }, listed: { $ne: false } }).toArray();
  enqueueRefresh(companies.map((c) => c._id));
  const fm = await metricsFor('company', companies.map((c) => c._id));
  const iposDocs = await (await col('ipos')).find({ published: true, 'effective.sectorId': id, 'feed.status': { $ne: 'listed' } }).toArray();
  return {
    id, name: s.name, description: s.description, icon: s.icon,
    subSectors: tax.subs.filter((x) => x.parentId === id).map((x) => ({ id: x._id, name: x.name })),
    companies: companies.map((c) => companyCard(c, fm.get(c._id), tax)).sort((a, b) => (b.metrics.marketCap?.value ?? -1) - (a.metrics.marketCap?.value ?? -1)),
    ipos: iposDocs.map((d) => ipoCard(d, tax)),
    pending: companies.filter((c) => c.dataStatus === 'pending').length,
  };
}

export async function compareCompanies(ids) {
  const tax = await loadTaxonomy();
  const companies = await (await col('companies')).find({ _id: { $in: ids } }).toArray();
  for (const c of companies) if (!c.lastUpdated) await refreshCompany(c._id).catch(() => null);
  const fresh = await (await col('companies')).find({ _id: { $in: ids } }).toArray();
  const fm = await metricsFor('company', ids);
  return { companies: ids.map((id) => fresh.find((c) => c._id === id)).filter(Boolean).map((c) => companyCard(c, fm.get(c._id), tax)) };
}

export async function listSectorIpos() {
  const tax = await loadTaxonomy();
  const docs = await (await col('ipos')).find({ published: true, 'feed.status': { $ne: 'listed' } }).toArray();
  const fin = await (await col('financials')).distinct('refId', { entity: 'ipo' });
  const order = { open: 0, upcoming: 1, closed: 2 };
  return docs
    .map((d) => ({ ...ipoCard(d, tax), hasFinancials: fin.includes(d._id) }))
    .sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3) || String(a.listingDate).localeCompare(String(b.listingDate)));
}

const normName = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/\b(ltd|limited|the|india|co|company|corporation|corp|inc)\b\.?/g, ' ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 1);

/** Best DB match for a company name from the RHP peer table. */
function matchCompany(name, companies) {
  const a = normName(name);
  if (!a.length) return null;
  let best = null;
  let bestScore = 0;
  for (const c of companies) {
    const b = new Set([...normName(c.name), ...normName(c.screenerName)]);
    const inter = a.filter((w) => b.has(w)).length;
    const score = inter / Math.max(a.length, 1);
    if (inter && a[0] && b.has(a[0]) && score > bestScore) { best = c; bestScore = score; }
  }
  return bestScore >= 0.5 ? best : null;
}

/** IPO-vs-peers payload. Peer priority: admin-assigned → RHP-named → same sub-sector → same sector. */
export async function ipoComparison(ipoId, requested) {
  const tax = await loadTaxonomy();
  const doc = await (await col('ipos')).findOne({ _id: ipoId });
  if (!doc) return null;
  const ipo = ipoCard(doc, tax);
  const allCompanies = await (await col('companies')).find({ dataStatus: { $ne: 'not_found' }, listed: { $ne: false }, sectorId: { $ne: null } }).toArray();
  const sectorCos = ipo.sectorId ? allCompanies.filter((c) => c.sectorId === ipo.sectorId) : [];

  const rhpRows = (doc.rhpPeers?.rows || []).filter((r) => !r.isIssuer);
  const rhpMatched = rhpRows.map((r) => ({ ...r, company: matchCompany(r.name, allCompanies) }));

  const ordered = [];
  const push = (c, reason) => { if (c && !ordered.some((o) => o.c._id === c._id)) ordered.push({ c, reason }); };
  for (const id of doc.peers || []) push(allCompanies.find((c) => c._id === id), 'admin');
  for (const r of rhpMatched) push(r.company, 'rhp');
  if (ipo.subSectorId) for (const c of sectorCos.filter((c) => c.subSectorId === ipo.subSectorId)) push(c, 'sub-sector');
  for (const c of sectorCos) push(c, 'sector');

  const suggested = ordered.slice(0, 4).map((o) => o.c._id);
  const selected = requested?.length ? requested.filter((id) => ordered.some((o) => o.c._id === id)) : suggested;
  enqueueRefresh(ordered.map((o) => o.c._id));
  for (const id of selected) {
    const c = allCompanies.find((x) => x._id === id);
    if (c && !c.lastUpdated) await refreshCompany(id).catch(() => null);
  }
  const fresh = await (await col('companies')).find({ _id: { $in: ordered.map((o) => o.c._id) } }).toArray();
  const fmCo = await metricsFor('company', selected);
  const fmIpo = await metricsFor('ipo', [ipoId]);

  return {
    ipo: { ...ipo, metrics: fmIpo.get(ipoId)?.metrics ?? {}, history: fmIpo.get(ipoId)?.history ?? [] },
    candidates: ordered.map(({ c, reason }) => {
      const fc = fresh.find((x) => x._id === c._id) || c;
      return { id: c._id, name: fc.screenerName || c.name, ticker: c.ticker, exchange: c.exchange, subSectorName: tax.byId.get(c.subSectorId)?.name ?? null, reason, dataStatus: fc.dataStatus };
    }),
    selected,
    peers: selected.map((id) => fresh.find((c) => c._id === id)).filter(Boolean).map((c) => companyCard(c, fmCo.get(c._id), tax)),
    rhpPeers: doc.rhpPeers ? {
      asOf: doc.rhpPeers.asOf,
      source: RHP_SOURCE,
      issuer: (doc.rhpPeers.rows || []).find((r) => r.isIssuer) ?? null,
      rows: rhpMatched.map(({ company, ...r }) => ({ ...r, companyId: company?._id ?? null, ticker: company?.ticker ?? null })),
    } : null,
  };
}

/* ============================================================
   Admin
   ============================================================ */

export async function adminOverview() {
  const ipos = await (await col('ipos')).find().sort({ 'feed.listingDate': 1 }).toArray();
  const tax = await loadTaxonomy();
  const companies = await (await col('companies')).find().sort({ sectorId: 1, name: 1 }).toArray();
  return {
    sectors: await listSectors(),
    ipos: ipos.map((d) => ({ ...ipoCard(d, tax), auto: d.auto ?? null, admin: d.admin ?? {}, peers: d.peers ?? [], published: d.published, rhpPeers: d.rhpPeers?.rows?.length ?? 0 })),
    companies: companies.map((c) => ({ id: c._id, name: c.screenerName || c.name, seedName: c.name, ticker: c.ticker, exchange: c.exchange, sectorId: c.sectorId, subSectorId: c.subSectorId, dataStatus: c.dataStatus, marketCap: c.marketCap ?? null, lastUpdated: c.lastUpdated ?? null, logo: c.logo ?? null })),
  };
}

export async function recomputeEffective(ipoId) {
  const ipos = await col('ipos');
  const d = await ipos.findOne({ _id: ipoId });
  if (d) await ipos.updateOne({ _id: ipoId }, { $set: { effective: effective(d), updatedAt: now() } });
}

/** Re-run auto classification for all IPOs (after keyword edits). */
export async function reclassifyAll() {
  const tax = await loadTaxonomy();
  const ipos = await col('ipos');
  const all = await ipos.find({ source: 'feed' }).toArray();
  for (const d of all) {
    const auto = classify(d.feed?.industry, tax);
    await ipos.updateOne({ _id: d._id }, { $set: { auto, effective: effective({ ...d, auto }) } });
  }
}

export { effective, loadTaxonomy };
