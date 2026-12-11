// Live IPO + GMP data from investorgain.com (robots.txt: Allow /, Content-Signal ai-input=yes).
// Everything is cached in memory, persisted to disk, and refreshed in the background,
// so a visitor never triggers more than one upstream request per TTL window.
import * as cheerio from 'cheerio';
import { cacheGet, cacheSet, mergeTicks } from './store.mjs';
import { parseRhp } from './sector/providers/rhp.mjs';

const BASE = 'https://www.investorgain.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
const LIVE_URL = `${BASE}/report/live-ipo-gmp/331/`;
const PERF_URL = `${BASE}/report/ipo-gmp-performance-tracker/377/`;

const CATALOGUE_TTL = 10 * 60_000;
const DETAIL_TTL_ACTIVE = 15 * 60_000;
const DETAIL_TTL_LISTED = 12 * 3600_000;

async function fetchHtml(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'en-IN,en;q=0.9' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return res.text();
}

/* ---------------- parsing helpers ---------------- */

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** "9-Dec" (no year) → ISO date closest to today; "4-Dec-26" → 2026-12-04. */
export function parseShortDate(s) {
  const m = String(s || '').trim().match(/^(\d{1,2})-([A-Za-z]{3})(?:-(\d{2,4}))?/);
  if (!m) return null;
  const day = +m[1];
  const mon = MONTHS[m[2].toLowerCase()];
  if (mon == null) return null;
  if (m[3]) return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], mon, day);
  const now = new Date();
  const y = now.getFullYear();
  const best = [y - 1, y, y + 1]
    .map((yy) => ({ yy, diff: Math.abs(Date.UTC(yy, mon, day) - now.getTime()) }))
    .sort((a, b) => a.diff - b.diff)[0];
  return iso(best.yy, mon, day);
}

/** "10th Dec 2026" → 2026-12-10 */
function parseLongDate(s) {
  const m = String(s || '').match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  return m && MONTHS[m[2].toLowerCase()] != null ? iso(+m[3], MONTHS[m[2].toLowerCase()], +m[1]) : null;
}

const num = (s) => {
  const v = parseFloat(String(s ?? '').replace(/[₹,\s]/g, '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(v) ? v : null;
};

/** Cloudflare e-mail obfuscation (used on "L@192.00") */
function decodeCfEmail(hex) {
  const key = parseInt(hex.slice(0, 2), 16);
  let out = '';
  for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  return out;
}

const idFromHref = (href) => {
  const m = String(href || '').match(/\/gmp\/([^/]+)\/(\d+)\//);
  return m ? { slug: m[1], id: +m[2] } : null;
};

const firstText = ($, el) => $(el).find('.mono-num').first().contents().first().text().trim() || $(el).text().trim();

/* ---------------- live GMP report ---------------- */

function parseLiveReport(html) {
  const $ = cheerio.load(html);
  const out = [];
  $('table tr').each((_, tr) => {
    const cell = (label) => $(tr).find(`td[data-label="${label}"]`);
    const nameTd = cell('Name');
    if (!nameTd.length) return;
    const ref = idFromHref(nameTd.find('a[href^="/gmp/"]').attr('href'));
    if (!ref) return;
    const name = nameTd.find('a[href^="/gmp/"]').attr('title') || nameTd.find('a').first().text().trim();
    const badges = nameTd.find('span.badge').map((__, b) => $(b).text().trim()).get();
    const board = badges.find((b) => /SME|IPO/.test(b)) || 'IPO';
    let status = null;
    if (badges.includes('U')) status = 'upcoming';
    else if (badges.includes('O')) status = 'open';
    else if (badges.includes('C')) status = 'closed';
    let listingPrice = null;
    const cf = nameTd.find('[data-cfemail]').attr('data-cfemail');
    if (cf) {
      const txt = decodeCfEmail(cf); // e.g. "L@192.00"
      if (/^L@/.test(txt)) { status = 'listed'; listingPrice = num(txt.slice(2)); }
    }
    if (!status && /L@/.test(nameTd.text())) status = 'listed';

    const gmpTd = cell('GMP');
    const gmpRaw = gmpTd.find('b').first().text().trim();
    const range = gmpTd.find('small').text().match(/([\d.-]+)\s*↓\s*\/\s*([\d.-]+)\s*↑/);
    const ratingLabel = $(tr).find('td').filter((__, td) => /Rating/.test($(td).attr('data-label') || '')).first();

    out.push({
      id: ref.id,
      slug: ref.slug,
      name,
      board: board === 'IPO' ? 'Mainboard' : board, // "NSE SME" | "BSE SME" | "Mainboard"
      status: status || 'upcoming',
      gmp: gmpRaw === '--' || gmpRaw === '' ? null : num(gmpRaw),
      gmpLow: range ? num(range[1]) : null,
      gmpHigh: range ? num(range[2]) : null,
      rating: (ratingLabel.text().match(/🔥/gu) || []).length,
      subscription: num(cell('Sub').text()),
      issuePrice: num(cell('Price (₹)').text()),
      sizeCr: num(cell('IPO Size').text()),
      lot: num(cell('Lot').text()),
      openDate: parseShortDate(firstText($, cell('Open'))),
      closeDate: parseShortDate(firstText($, cell('Close'))),
      allotmentDate: parseShortDate(firstText($, cell('BoA Dt'))),
      listingDate: parseShortDate(firstText($, cell('Listing'))),
      gmpUpdated: cell('Updated-On').text().trim() || null,
      anchor: /✅/.test(cell('Anchor').text()) ? true : /❌/.test(cell('Anchor').text()) ? false : null,
      listingPrice,
    });
  });
  return out;
}

/* ---------------- performance tracker (recent listings) ---------------- */

function parsePerformance(html) {
  const $ = cheerio.load(html);
  const out = [];
  $('table tr').each((_, tr) => {
    const cell = (label) => $(tr).find(`td[data-label="${label}"]`);
    const ipoTd = cell('IPO');
    if (!ipoTd.length) return;
    const a = ipoTd.find('a[href^="/gmp/"]');
    const ref = idFromHref(a.attr('href'));
    if (!ref) return;
    const sym = cell('Symbol').text().trim().split(',').map((s) => s.trim()).filter(Boolean);
    const priceAndPct = (label) => {
      const t = cell(label).text();
      const m = t.match(/([\d,.]+)\s*\(\s*(-?[\d.]+)%\)/);
      const v = m ? num(m[1]) : num(t);
      return v && v > 0 ? v : null;
    };
    out.push({
      id: ref.id,
      slug: ref.slug,
      name: (a.attr('title') || a.text().trim()).replace(/\s+SME$/i, ''),
      sme: /SME/.test(ipoTd.text()),
      symbol: sym.find((s) => /[A-Z]/.test(s) && !/^\d+$/.test(s)) || null,
      bseCode: sym.find((s) => /^\d+$/.test(s)) || null,
      listingDate: parseShortDate(cell('Listing Dt').text()),
      sizeCr: num(cell('Size').text()),
      subscription: num(cell('Sub').text()),
      gmp: num(cell('GMP').text()),
      issuePrice: num(cell('Price').text()),
      listingPrice: priceAndPct('Listing Price'),
      listingDayClose: priceAndPct('Listing Day Close'),
      ltp: priceAndPct('Closing Price (LTP)'),
    });
  });
  return out;
}

/* ---------------- per-IPO page (embedded Next.js payload) ---------------- */

export function parseDetail(html, id) {
  const u = html.replace(/\\"/g, '"');
  const at = Math.max(0, u.indexOf(`"ig_ipo_id":${id}`));
  const scope = u.slice(Math.max(0, at - 4000), at + 60_000);
  const field = (k) => {
    const m = scope.match(new RegExp(`"${k}":(?:"([^"]*)"|(-?[\\d.]+))`));
    if (!m) return null;
    if (m[1] == null) return m[2];
    try { return JSON.parse(`"${m[1]}"`); } catch { return m[1]; } // decode & etc.
  };
  let ticks = [];
  const hm = u.match(/"gmpHistoryData":(\[[^\]]*\])/);
  if (hm) {
    try {
      ticks = JSON.parse(hm[1])
        .map((r) => ({ t: Math.floor(Date.parse(r.gmp_time) / 1000), gmp: num(r.gmp), placeholder: r.gmp_cr_dt == null }))
        .filter((r) => Number.isFinite(r.t) && r.gmp != null);
    } catch { /* keep empty */ }
  }
  // drop leading placeholder zeros the source inserts before quotes begin
  while (ticks.length && ticks[0].placeholder && ticks[0].gmp === 0) ticks.shift();
  ticks = ticks.map(({ t, gmp }) => ({ t, gmp }));

  const dateOnly = (v) => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
  const sizeAmt = num(field('ttl_issue_size_in_amt') ?? field('issue_size_in_amt'));
  return {
    companyName: field('company_name'),
    sector: field('company_sector') || null,
    category: field('issue_category'), // Mainline | SME
    priceLow: num(field('issue_price_lower')),
    priceHigh: num(field('issue_price_upper')),
    lot: num(field('market_lot_size')),
    faceValue: num(field('face_value')),
    sizeCr: sizeAmt ? Math.round((sizeAmt / 1e7) * 100) / 100 : null,
    openDate: dateOnly(field('issue_open_date')) || field('issue_open_dt_json'),
    closeDate: dateOnly(field('issue_close_date')) || field('issue_end_dt_json'),
    allotmentDate: dateOnly(field('timetable_boa_dt')),
    refundDate: dateOnly(field('timetable_refunds_dt')),
    creditDate: dateOnly(field('timetable_share_credit_dt')),
    listingDate: parseLongDate(field('timetable_listing_dt')),
    anchorDate: dateOnly(field('timetable_anchor_bid_dt')),
    listingAt: field('ipo_listing_at'),
    symbol: field('nse_symbol') || field('nse_script_symbol') || null,
    bseCode: field('bse_scripcode') || field('bse_script_code') || null,
    website: field('website'),
    peRatio: num(field('pe_ratio')),
    marketCapCr: num(field('market_cap')),
    promoterPre: num(field('promoter_shareholding_pre_issue')),
    promoterPost: num(field('promoter_shareholding_post_issue')),
    sourceUpdated: field('last_updated'),
    ticks,
    rhp: (() => { try { return parseRhp(html, field); } catch (e) { console.warn(`[rhp ${id}]`, e.message); return null; } })(),
  };
}

/* ---------------- catalogue ---------------- */

let refreshing = null;

async function buildCatalogue() {
  const [liveHtml, perfHtml] = await Promise.all([fetchHtml(LIVE_URL), fetchHtml(PERF_URL).catch(() => null)]);
  const live = parseLiveReport(liveHtml);
  if (!live.length) throw new Error('Live GMP report parsed to zero rows (layout change?)');
  const perf = perfHtml ? parsePerformance(perfHtml) : [];
  const byId = new Map();
  for (const p of perf) {
    byId.set(p.id, {
      id: p.id, slug: p.slug, name: p.name, board: p.sme ? 'SME' : 'Mainboard', status: 'listed',
      gmp: p.gmp, issuePrice: p.issuePrice, sizeCr: p.sizeCr, subscription: p.subscription,
      listingDate: p.listingDate, symbol: p.symbol, bseCode: p.bseCode,
      listingPrice: p.listingPrice, listingDayClose: p.listingDayClose, ltp: p.ltp,
    });
  }
  for (const l of live) {
    const prev = byId.get(l.id) || {};
    const merged = { ...prev };
    for (const [k, v] of Object.entries(l)) if (v != null) merged[k] = v;
    if (prev.status === 'listed') merged.status = 'listed';
    byId.set(l.id, merged);
  }
  const ipos = [...byId.values()].map((i) => ({
    ...i,
    sme: /SME/.test(i.board),
    gmpPct: i.gmp != null && i.issuePrice ? +((i.gmp / i.issuePrice) * 100).toFixed(2) : null,
    listingGainPct: i.listingPrice && i.issuePrice ? +(((i.listingPrice - i.issuePrice) / i.issuePrice) * 100).toFixed(2) : null,
    sourceUrl: `${BASE}/gmp/${i.slug}/${i.id}/`,
  }));
  const data = { fetchedAt: new Date().toISOString(), source: 'investorgain.com', ipos };
  cacheSet('catalogue', data);
  return data;
}

function refreshCatalogue() {
  refreshing ??= buildCatalogue().finally(() => { refreshing = null; });
  return refreshing;
}

export async function getCatalogue() {
  const cached = cacheGet('catalogue');
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < CATALOGUE_TTL) return withSparks(cached);
  if (cached) {
    refreshCatalogue().catch((e) => console.warn('[catalogue] refresh failed:', e.message));
    return withSparks({ ...cached, stale: true });
  }
  return withSparks(await refreshCatalogue());
}

/** Attach daily-close GMP sparklines from any cached detail. */
function withSparks(cat) {
  return {
    ...cat,
    ipos: cat.ipos.map((i) => {
      const d = cacheGet(`detail.${i.id}`);
      if (!d?.ticks?.length) return i;
      const byDay = new Map();
      for (const t of d.ticks) byDay.set(new Date(t.t * 1000).toISOString().slice(0, 10), t.gmp);
      return { ...i, spark: [...byDay.values()].slice(-20) };
    }),
  };
}

/* ---------------- details ---------------- */

const inflight = new Map();

export async function getDetail(id) {
  const cat = await getCatalogue();
  const summary = cat.ipos.find((i) => i.id === id);
  if (!summary) return null;
  const key = `detail.${id}`;
  const cached = cacheGet(key);
  const ttl = summary.status === 'listed' ? DETAIL_TTL_LISTED : DETAIL_TTL_ACTIVE;
  // details cached before prospectus parsing existed are refreshed once
  const fresh = cached && 'rhp' in cached && Date.now() - Date.parse(cached.fetchedAt) < ttl;
  const load = () => {
    if (!inflight.has(id)) {
      inflight.set(id, (async () => {
        const html = await fetchHtml(summary.sourceUrl);
        const d = parseDetail(html, id);
        d.ticks = mergeTicks(id, d.ticks); // keep every tick we've ever seen
        const out = { ...d, fetchedAt: new Date().toISOString() };
        cacheSet(key, out);
        return out;
      })().finally(() => inflight.delete(id)));
    }
    return inflight.get(id);
  };
  let detail = cached;
  let stale = false;
  if (!fresh) {
    if (cached) { stale = true; load().catch((e) => console.warn(`[detail ${id}]`, e.message)); }
    else detail = await load();
  }
  // summary (live report) wins for fast-moving fields; record fills gaps
  const merged = { ...detail, ...Object.fromEntries(Object.entries(summary).filter(([, v]) => v != null)) };
  merged.priceBand = detail.priceLow && detail.priceHigh ? `${detail.priceLow}–${detail.priceHigh}` : null;
  merged.symbol = summary.symbol || detail.symbol;
  merged.bseCode = summary.bseCode || detail.bseCode;
  merged.listingDate = summary.listingDate || detail.listingDate;
  merged.ticks = detail.ticks;
  merged.stale = stale;
  return merged;
}

/** Background warm-up: keep active IPOs' GMP histories fresh (polite: sequential, spaced). */
export function startScheduler() {
  const tick = async () => {
    try {
      const cat = await refreshCatalogue();
      const active = cat.ipos.filter((i) => i.status !== 'listed' || daysAgo(i.listingDate) <= 3);
      for (const i of active) {
        await getDetail(i.id).catch((e) => console.warn(`[warm ${i.id}]`, e.message));
        await new Promise((r) => setTimeout(r, 1500));
      }
      console.log(`[scheduler] catalogue ${cat.ipos.length} IPOs, warmed ${active.length} GMP histories`);
    } catch (e) {
      console.warn('[scheduler]', e.message);
    }
  };
  tick();
  setInterval(tick, CATALOGUE_TTL);
}

const daysAgo = (d) => (d ? (Date.now() - Date.parse(d)) / 86_400_000 : Infinity);
