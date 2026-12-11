import type { Candle, Tick } from '../types';

/** Daily OHLC of the grey-market premium, built from intraday GMP quotes. */
export function ticksToDaily(ticks: Tick[]): Candle[] {
  const out: Candle[] = [];
  for (const { t, gmp } of ticks) {
    const day = Math.floor(t / 86400) * 86400;
    const last = out[out.length - 1];
    if (last && last.t === day) {
      last.h = Math.max(last.h, gmp);
      last.l = Math.min(last.l, gmp);
      last.c = gmp;
      last.v++;
    } else out.push({ t: day, o: last ? last.c : gmp, h: Math.max(gmp, last ? last.c : gmp), l: Math.min(gmp, last ? last.c : gmp), c: gmp, v: 1 });
  }
  return out;
}

/** Weekly bars (Mon-start) from daily bars. */
export function toWeekly(daily: Candle[]): Candle[] {
  const out: Candle[] = [];
  for (const c of daily) {
    const dow = (new Date(c.t * 1000).getUTCDay() + 6) % 7;
    const wk = c.t - dow * 86400;
    const last = out[out.length - 1];
    if (last && last.t === wk) {
      last.h = Math.max(last.h, c.h);
      last.l = Math.min(last.l, c.l);
      last.c = c.c;
      last.v += c.v;
    } else out.push({ ...c, t: wk });
  }
  return out;
}

export const pct = (a: number, b: number) => ((a - b) / Math.abs(b || 1)) * 100;
