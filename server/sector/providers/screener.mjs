// Listed-company fundamentals from Screener.in company pages (allowed by its robots.txt).
// Everything returned carries its period; nothing is estimated. Missing rows stay null.
import * as cheerio from 'cheerio';

const BASE = 'https://www.screener.in';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

export const SOURCE = 'Screener.in';

const num = (s) => {
  if (s == null) return null;
  const t = String(s).replace(/[₹,%\s]|Cr\.?/g, '').replace(/^\+/, '');
  if (t === '' || t === '-' || t === '—') return null;
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : null;
};
const clean = (s) => s.replace(/ /g, ' ').replace(/\s*\+\s*$/, '').replace(/\s+/g, ' ').trim();

/** "Mar 2026" → { period: 'FY2026', label: 'FY2026 (year ended Mar 2026)', periodEnd: '2026-03-31' } */
export function fyFromLabel(label) {
  const m = String(label).match(/([A-Za-z]{3})\s+(\d{4})/);
  if (!m) return null;
  const mon = MONTHS[m[1].toLowerCase()];
  const y = +m[2];
  const end = new Date(Date.UTC(y, mon, 0)).toISOString().slice(0, 10);
  if (mon === 3) return { period: `FY${y}`, label: `FY${y}`, periodEnd: end };
  return { period: `FY-${m[1]}${y}`, label: `Year ended ${m[1]} ${y}`, periodEnd: end };
}

function table($, sectionId) {
  const sec = $(`section#${sectionId}`).first();
  const t = sec.find('table.data-table').first();
  if (!t.length) return null;
  const heads = t.find('thead th').map((_, th) => clean($(th).text())).get().slice(1);
  const rows = {};
  t.find('tbody tr').each((_, tr) => {
    const cells = $(tr).find('td');
    const key = clean($(cells[0]).text());
    if (!key) return;
    rows[key] = cells.slice(1).map((__, td) => clean($(td).text())).get();
  });
  return { heads, rows };
}

const pick = (rows, ...names) => {
  for (const n of names) {
    const k = Object.keys(rows).find((r) => r.toLowerCase() === n.toLowerCase());
    if (k) return rows[k];
  }
  return null;
};

async function fetchPage(path) {
  const res = await fetch(BASE + path, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(20_000), redirect: 'follow' });
  if (res.status === 404) return { status: 404 };
  if (!res.ok) throw new Error(`Screener HTTP ${res.status}`);
  return { status: 200, html: await res.text(), url: res.url };
}

function parse(html, url, statement) {
  const $ = cheerio.load(html);
  const name = clean($('h1').first().text());
  // NSE industry classification shown on the page: [industry, basic industry]
  const industries = $('a[href^="/market/"]').map((_, a) => clean($(a).text())).get().filter(Boolean);
  const top = {};
  $('#top-ratios li').each((_, li) => {
    const k = clean($(li).find('.name').text());
    top[k] = $(li).find('.number').map((__, n) => $(n).text()).get();
  });
  const pl = table($, 'profit-loss');
  const bs = table($, 'balance-sheet');
  const ratios = table($, 'ratios');
  const shp = table($, 'shareholding');
  if (!pl || !pl.heads.length) return null;

  const isBank = !!(bs && pick(bs.rows, 'Deposits'));
  const sales = pick(pl.rows, 'Sales', 'Revenue');
  const growth = pick(pl.rows, 'Sales growth', 'Revenue growth');
  const profit = pick(pl.rows, 'Net Profit');
  const eps = pick(pl.rows, 'EPS in Rs');
  const opm = pick(pl.rows, 'OPM %');
  const roceRow = ratios ? pick(ratios.rows, 'ROCE %') : null;

  // Annual columns only (skip TTM)
  const years = [];
  pl.heads.forEach((h, i) => {
    const fy = fyFromLabel(h);
    if (!fy || /ttm/i.test(h)) return;
    const rev = num(sales?.[i]);
    const pat = num(profit?.[i]);
    const prevRev = i > 0 ? num(sales?.[i - 1]) : null;
    const bsIdx = bs ? bs.heads.indexOf(h) : -1;
    let de = null;
    if (bs && bsIdx >= 0 && !isBank) {
      const borrow = num(pick(bs.rows, 'Borrowings', 'Borrowing')?.[bsIdx]);
      const equity = (num(pick(bs.rows, 'Equity Capital')?.[bsIdx]) ?? 0) + (num(pick(bs.rows, 'Reserves')?.[bsIdx]) ?? 0);
      if (borrow != null && equity > 0) de = +(borrow / equity).toFixed(2);
    }
    const rIdx = ratios ? ratios.heads.indexOf(h) : -1;
    years.push({
      ...fy,
      metrics: {
        revenue: rev,
        revenueGrowth: num(growth?.[i]) ?? (rev != null && prevRev ? +(((rev - prevRev) / Math.abs(prevRev)) * 100).toFixed(1) : null),
        pat,
        eps: num(eps?.[i]),
        opm: num(opm?.[i]),
        npm: rev && pat != null ? +((pat / rev) * 100).toFixed(1) : null,
        roce: rIdx >= 0 ? num(roceRow?.[rIdx]) : null,
        debtToEquity: de,
      },
      notes: {
        ...(isBank ? { revenue: 'Revenue (interest earned + other)', debtToEquity: 'Not meaningful for banks', opm: 'Not reported for banks' } : {}),
        npm: 'Derived: net profit ÷ revenue',
        ...(de != null ? { debtToEquity: 'Derived: borrowings ÷ (equity capital + reserves)' } : {}),
        ...(growth ? {} : { revenueGrowth: 'Derived from consecutive years' }),
      },
    });
  });

  const price = num(top['Current Price']?.[0]);
  const bookValue = num(top['Book Value']?.[0]);
  let promoter = null;
  let promoterPeriod = null;
  if (shp) {
    const row = pick(shp.rows, 'Promoters');
    if (row) {
      promoter = num(row[row.length - 1]);
      promoterPeriod = shp.heads[shp.heads.length - 1];
    }
  }
  const ttmIdx = pl.heads.findIndex((h) => /ttm/i.test(h));
  const epsTtm = ttmIdx >= 0 ? num(eps?.[ttmIdx]) : null;
  const latestFy = years[years.length - 1];
  if (latestFy) latestFy.metrics.roe = num(top['ROE']?.[0]); // Screener's ROE is for the latest financial year

  const mcap = num(top['Market Cap']?.[0]);
  return {
    name,
    url,
    statement,
    isBank,
    industries: [...new Set(industries)],
    // per-share basis used to recompute valuations from each day's official close
    basis: {
      sharesOut: mcap && price ? Math.round((mcap * 1e7) / price) : null, // derived: market cap ÷ price
      epsTtm: epsTtm ?? latestFy?.metrics.eps ?? null,
      epsBasis: epsTtm != null ? 'TTM' : latestFy ? latestFy.label : null,
      bookValuePerShare: bookValue,
    },
    snapshot: {
      marketCap: num(top['Market Cap']?.[0]),
      price,
      pe: num(top['Stock P/E']?.[0]),
      bookValue,
      pb: price && bookValue ? +(price / bookValue).toFixed(2) : null,
      roe: num(top['ROE']?.[0]),
      roce: num(top['ROCE']?.[0]),
      promoterHolding: promoter,
      promoterPeriod,
    },
    years: years.slice(-5),
  };
}

/** Fetch consolidated figures, falling back to standalone when no consolidated accounts exist. */
export async function fetchCompany(ticker) {
  const sym = encodeURIComponent(ticker);
  const cons = await fetchPage(`/company/${sym}/consolidated/`);
  if (cons.status === 404) return { notFound: true };
  const parsed = parse(cons.html, cons.url, 'Consolidated');
  if (parsed && parsed.years.some((y) => y.metrics.revenue != null)) return parsed;
  const sa = await fetchPage(`/company/${sym}/`);
  if (sa.status === 404) return { notFound: true };
  const p2 = parse(sa.html, sa.url, 'Standalone');
  return p2 ?? { notFound: true };
}
