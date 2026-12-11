// IPO prospectus (RHP/DRHP) figures embedded in investorgain.com IPO pages:
//   - KPIs with "as of" dates (ROE, ROCE, D/E, RoNW, PAT margin, EBITDA margin, EPS pre/post, NAV)
//   - issue valuation at the upper price band (P/E, P/BV, market cap)
//   - restated financial table by period (₹ crore)
//   - the RHP's own peer-comparison table (peers named by the company)
import * as cheerio from 'cheerio';

const B = '\\';
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

const num = (s) => {
  if (s == null) return null;
  const t = String(s).replace(/[₹,%\s]/g, '');
  if (t === '' || t === '-') return null;
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : null;
};

/** Undo the (possibly double) JSON escaping of HTML chunks in the Next.js payload. */
function unescapeChunks(html) {
  return html
    .split(B + 'u003c').join('<')
    .split(B + 'u003e').join('>')
    .split(B + 'u0026').join('&')
    .split(B + '"').join('"')
    .split(B + 'n').join('\n');
}

/** "30 Sep 2026" / "31 Mar 2026" → { period, label, periodEnd } */
function periodFromHeader(h) {
  const m = String(h).match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (!m) return null;
  const mon = MONTHS[m[2].toLowerCase()];
  const y = +m[3];
  const end = `${y}-${String(mon).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}`;
  if (mon === 3) return { period: `FY${y}`, label: `FY${y}`, periodEnd: end, annual: true };
  return { period: `P-${end}`, label: `Period ended ${m[1]} ${m[2]} ${y}`, periodEnd: end, annual: false };
}

function tableNear(u, marker) {
  const j = u.indexOf(marker);
  if (j < 0) return null;
  const t0 = u.lastIndexOf('<table', j);
  const t1 = u.indexOf('</table>', j);
  if (t0 < 0 || t1 < 0) return null;
  const $ = cheerio.load(u.slice(t0, t1 + 8));
  const rows = $('tr').map((_, tr) => [$(tr).find('th,td').map((__, c) => $(c).text().replace(/\s+/g, ' ').trim()).get()]).get();
  return { rows, before: u.slice(Math.max(0, t0 - 1500), t0) };
}

export function parseRhp(html, field) {
  const u = unescapeChunks(html);

  // KPIs
  const kpiAsOf = field('kpi_as_of_date');
  const kpi = {
    asOf: kpiAsOf,
    roe: num(field('kpi_roe')),
    roce: num(field('kpi_roce')),
    debtToEquity: num(field('kpi_debt_equity')),
    ronw: num(field('kpi_ronw')),
    patMargin: num(field('kpi_pat_margin')),
    ebitdaMargin: num(field('kpi_ebitda')),
    eps: num(field('kpi_eps')),
    epsPost: num(field('kpi_eps_post')),
    nav: num(field('nav')),
  };
  const issue = {
    pe: num(field('pe_ratio')),
    pePost: num(field('pe_ratio_post')),
    pb: num(field('price_to_book_value')),
    marketCap: num(field('market_cap')),
  };

  // Restated financials table
  let financials = null;
  const fin = tableNear(u, '>Total Income<');
  if (fin && fin.rows.length > 1) {
    const heads = fin.rows[0].slice(1);
    const rowOf = (re) => fin.rows.find((r) => re.test(r[0] || ''));
    const unitRow = fin.rows.find((r) => r.length === 1 && /crore|lakh|million/i.test(r[0]));
    const unit = /lakh/i.test(unitRow?.[0] || '') ? 'lakh' : /million/i.test(unitRow?.[0] || '') ? 'million' : 'crore';
    const toCr = (v) => (v == null ? null : unit === 'lakh' ? v / 100 : unit === 'million' ? v / 10 : v);
    const stmt = (fin.before.match(/Restated\s+(Consolidated|Standalone)/i) || [])[1];
    const series = (re) => heads.map((_, i) => toCr(num(rowOf(re)?.[i + 1])));
    financials = {
      statement: stmt ? `Restated ${stmt.toLowerCase()}` : 'Restated',
      periods: heads.map(periodFromHeader),
      totalIncome: series(/^total income/i),
      pat: series(/^profit after tax/i),
      ebitda: series(/^ebitda/i),
      netWorth: series(/^net worth/i),
      borrowing: series(/^total borrowing/i),
      assets: series(/^assets/i),
      unit,
    };
  }

  // RHP peer comparison
  let peers = null;
  const pt = tableNear(u, '>Company Name<');
  if (pt && pt.rows.length > 1 && /EPS/i.test(pt.rows[0].join(' '))) {
    const h = pt.rows[0].map((x) => x.toLowerCase());
    const idx = (re) => h.findIndex((x) => re.test(x));
    const iEps = idx(/eps.*basic/);
    const iEpsD = idx(/eps.*dilut/);
    const iNav = idx(/nav/);
    const iPe = idx(/p\/e/);
    const iRonw = idx(/ronw/);
    const iPb = idx(/p\/bv|p\/b/);
    const asOfText = (pt.before.match(/\(As on ([^)]+)\)/i) || [])[1] || null;
    peers = {
      asOf: asOfText,
      rows: pt.rows.slice(1).filter((r) => r[0]).map((r, k) => ({
        name: r[0],
        isIssuer: k === 0,
        epsBasic: num(r[iEps]),
        epsDiluted: num(r[iEpsD]),
        nav: num(r[iNav]),
        pe: num(r[iPe]),
        ronw: num(r[iRonw]),
        pb: num(r[iPb]),
      })),
    };
  }

  return { kpi, issue, financials, peers };
}
