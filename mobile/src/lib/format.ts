const DAY = 86_400_000;
const IST_OFFSET = 19_800_000;

const toUtc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (d: string, n: number) => fromUtc(toUtc(d) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / DAY);
/** Today's date in India (IST), regardless of the viewer's timezone. */
export const todayIST = () => new Date(Date.now() + IST_OFFSET).toISOString().slice(0, 10);
/** "Now" as IST wall-clock epoch seconds — same convention as ticks/candles. */
export const nowISTSec = () => Math.floor((Date.now() + IST_OFFSET) / 1000);
export const isoToSec = (d: string) => Math.floor(toUtc(d) / 1000);
export const secToIso = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const fmtDate = (d?: string | null, withYear = true) =>
  !d ? '—' : `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}${withYear ? ' ' + d.slice(0, 4) : ''}`;
export const fmtDay = (d: string) => DAYS[new Date(toUtc(d)).getUTCDay()];
export const fmtDateTime = (t: number) => {
  const d = new Date(t * 1000);
  const h = d.getUTCHours();
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${((h + 11) % 12) + 1}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};
export const fmtTime = (t: number) => {
  const d = new Date(t * 1000);
  const h = d.getUTCHours();
  return `${((h + 11) % 12) + 1}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
const ok = (v: number | undefined | null): v is number => v != null && isFinite(v);
export const fmtPrice = (v?: number | null) => (ok(v) ? `₹${inr.format(v)}` : '—');
export const fmtNum = (v?: number | null) => (ok(v) ? inr.format(v) : '—');
export const fmtSigned = (v?: number | null, unit = '₹') =>
  ok(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${unit}${inr.format(Math.abs(v))}` : '—';
export const fmtPct = (v?: number | null, digits = 1) =>
  ok(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}%` : '—';
export const fmtCr = (v?: number | null) =>
  !ok(v) ? '—' : v >= 1000 ? `₹${inr.format(Math.round(v))} Cr` : `₹${inr.format(v)} Cr`;
export const fmtX = (v?: number | null) => (ok(v) ? `${v >= 100 ? Math.round(v) : v.toFixed(2)}×` : '—');
export const fmtVol = (v: number) =>
  v >= 1e7 ? `${(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `${(v / 1e5).toFixed(2)} L` : inr.format(v);
export const signClass = (v?: number | null) => (!ok(v) || v === 0 ? '' : v > 0 ? 'pos' : 'neg');

export function relTime(ms: number | null) {
  if (ms == null) return '—';
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

/** "today", "tomorrow", "in 3 days", "2 days ago" */
export function relDay(d?: string | null) {
  if (!d) return '';
  const n = daysBetween(todayIST(), d);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
