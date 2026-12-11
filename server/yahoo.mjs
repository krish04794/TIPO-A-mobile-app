// Post-listing OHLC from Yahoo Finance's public chart endpoint.
import { cacheGet, cacheSet } from './store.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
const INTERVALS = { '5m': 59, '15m': 59, '1h': 720, '1d': 365 * 30 }; // max lookback (days) Yahoo allows
const mem = new Map();

/**
 * Returns candles with `t` = epoch seconds shifted to exchange wall-clock (IST),
 * so charts display Indian market times without timezone handling on the client.
 */
export async function getCandles(ticker, interval, from) {
  if (!INTERVALS[interval]) throw Object.assign(new Error('Unsupported interval'), { status: 400 });
  if (!/^[A-Z0-9&.-]{1,25}\.(NS|BO)$/.test(ticker)) throw Object.assign(new Error('Bad ticker'), { status: 400 });
  const key = `${ticker}|${interval}|${from}`;
  const ttl = interval === '1d' ? 30 * 60_000 : 3 * 60_000;
  const hit = mem.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data;

  const now = Math.floor(Date.now() / 1000);
  const earliest = now - INTERVALS[interval] * 86400;
  const p1 = Math.max(earliest, Math.floor(Date.parse(from + 'T00:00:00+05:30') / 1000) - 86400);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?period1=${p1}&period2=${now}&interval=${interval}&includePrePost=false`;
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw Object.assign(new Error(`Yahoo HTTP ${res.status}`), { status: 502 });
  const json = await res.json();
  const r = json.chart?.result?.[0];
  if (!r?.timestamp) throw Object.assign(new Error(json.chart?.error?.description || 'No data for symbol'), { status: 404 });
  const q = r.indicators.quote[0];
  const off = r.meta.gmtoffset || 19800;
  const candles = [];
  r.timestamp.forEach((ts, i) => {
    const [o, h, l, c] = [q.open[i], q.high[i], q.low[i], q.close[i]];
    if (o == null || h == null || l == null || c == null) return;
    let t = ts + off;
    if (interval === '1d') t = Math.floor(t / 86400) * 86400; // align daily bars to midnight
    if (candles.length && candles[candles.length - 1].t >= t) return;
    candles.push({ t, o: +o.toFixed(2), h: +h.toFixed(2), l: +l.toFixed(2), c: +c.toFixed(2), v: q.volume[i] ?? 0 });
  });
  const data = {
    ticker, interval, candles,
    price: r.meta.regularMarketPrice ?? null,
    prevClose: r.meta.chartPreviousClose ?? null,
    marketTime: r.meta.regularMarketTime ? r.meta.regularMarketTime + off : null,
    fetchedAt: new Date().toISOString(),
  };
  mem.set(key, { at: Date.now(), data });
  if (interval === '1d') cacheSet(`yahoo.${ticker}`, data); // last-good fallback
  return data;
}

export function lastGoodDaily(ticker) {
  return cacheGet(`yahoo.${ticker}`);
}

/** Picks the first Yahoo ticker that returns data: NSE SME uses SYMBOL-SM.NS, mainboard SYMBOL.NS, BSE CODE.BO. */
export async function resolveTicker(ipo) {
  const key = `ticker.${ipo.id}`;
  const known = cacheGet(key);
  if (known?.ticker) return known.ticker;
  const s = ipo.symbol;
  const cands = [...new Set([
    s && (ipo.sme ? `${s}-SM.NS` : `${s}.NS`),
    s && `${s}.NS`,
    s && `${s}-SM.NS`,
    ipo.bseCode && `${ipo.bseCode}.BO`,
  ].filter(Boolean))];
  if (!s && !ipo.bseCode) {
    const found = await searchTicker(ipo.companyName || ipo.name).catch(() => null);
    if (found) cands.push(found);
  }
  for (const t of cands) {
    const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(t)}?range=5d&interval=1d`, {
      headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (res?.ok) {
      const j = await res.json().catch(() => null);
      if (j?.chart?.result?.[0]?.timestamp?.length) {
        cacheSet(key, { ticker: t });
        return t;
      }
    }
  }
  return null;
}

/** Resolve an NSE/BSE ticker from a company name via Yahoo search. */
export async function searchTicker(name) {
  const q = name.replace(/\b(ltd|limited|ipo)\b\.?/gi, '').trim();
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=6&newsCount=0`;
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return null;
  const json = await res.json();
  const hit = (json.quotes || []).find((x) => /\.(NS|BO)$/.test(x.symbol || ''));
  return hit?.symbol ?? null;
}
