// Official NSE public files:
//   - EQUITY_L.csv / SME_EQUITY_L.csv : every listed company with its official symbol and ISIN
//   - sec_bhavdata_full_DDMMYYYY.csv  : end-of-day prices (bhavcopy) for every security, published after market close
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
const ARCHIVE = 'https://nsearchives.nseindia.com';
export const SOURCE = 'NSE bhavcopy (official end-of-day prices)';

// equity series: EQ/BE/BZ mainboard, SM/ST/SZ SME (Emerge)
const EQUITY_SERIES = new Set(['EQ', 'BE', 'BZ', 'SM', 'ST', 'SZ']);
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/csv,*/*' }, signal: AbortSignal.timeout(30_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`NSE HTTP ${res.status} for ${url.split('/').pop()}`);
  const text = await res.text();
  // NSE serves an HTML error page with 200 for some missing files
  if (/^\s*</.test(text)) return null;
  return text;
}

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const head = lines[0].split(',').map((h) => h.trim().toUpperCase());
  return lines.slice(1).map((l) => {
    const cells = l.split(',').map((c) => c.trim());
    return Object.fromEntries(head.map((h, i) => [h, cells[i] ?? '']));
  });
}

/** "06-OCT-2008" or "08-Dec-26" → ISO date */
function isoDate(s) {
  const m = String(s).match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/);
  if (!m) return null;
  const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  return `${y}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

const num = (s) => {
  const v = parseFloat(String(s).replace(/,/g, ''));
  return Number.isFinite(v) ? v : null;
};

/** Every NSE-listed company (mainboard + SME) with official symbol, name and ISIN. */
export async function fetchEquityList() {
  const [main, sme] = await Promise.all([
    get(`${ARCHIVE}/content/equities/EQUITY_L.csv`),
    get(`${ARCHIVE}/emerge/corporates/content/SME_EQUITY_L.csv`),
  ]);
  if (!main) throw new Error('NSE equity list unavailable');
  const rows = [];
  for (const r of parseCsv(main)) {
    if (!r.SYMBOL) continue;
    rows.push({ ticker: r.SYMBOL, name: r['NAME OF COMPANY'], series: r.SERIES, isin: r['ISIN NUMBER'] || null, listedOn: isoDate(r['DATE OF LISTING']), board: 'Mainboard' });
  }
  for (const r of sme ? parseCsv(sme) : []) {
    if (!r.SYMBOL) continue;
    rows.push({ ticker: r.SYMBOL, name: r.NAME_OF_COMPANY, series: r.SERIES, isin: r.ISIN_NUMBER || null, listedOn: isoDate(r.DATE_OF_LISTING), board: 'SME' });
  }
  return rows;
}

/** End-of-day prices for one trading date (YYYY-MM-DD). Returns null when NSE hasn't published (yet) or it's a holiday. */
export async function fetchBhavcopy(dateIso) {
  const [y, m, d] = dateIso.split('-');
  const text = await get(`${ARCHIVE}/products/content/sec_bhavdata_full_${d}${m}${y}.csv`);
  if (!text) return null;
  const rows = parseCsv(text)
    .filter((r) => EQUITY_SERIES.has(r.SERIES))
    .map((r) => ({
      symbol: r.SYMBOL,
      series: r.SERIES,
      date: isoDate(r.DATE1) ?? dateIso,
      prevClose: num(r.PREV_CLOSE),
      open: num(r.OPEN_PRICE),
      high: num(r.HIGH_PRICE),
      low: num(r.LOW_PRICE),
      close: num(r.CLOSE_PRICE),
      volume: num(r.TTL_TRD_QNTY),
      turnoverLacs: num(r.TURNOVER_LACS),
      trades: num(r.NO_OF_TRADES),
      deliveryPct: num(r.DELIV_PER),
    }))
    .filter((r) => r.close != null);
  // a file for a different date (e.g. a stale redirect) is treated as "not published"
  if (!rows.length || rows[0].date !== dateIso) return null;
  return rows;
}
