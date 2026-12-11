import type { Level } from '../types';

export interface Bar {
  high: number;
  low: number;
  close: number;
}

interface Pivot {
  price: number;
  index: number;
}

/**
 * Detects horizontal support/resistance using fractal pivots + clustering.
 *
 * 1. A pivot high is a bar whose high is the max of the `window` bars on each
 *    side (pivot low likewise). Series endpoints count with a half window so
 *    short GMP histories still produce levels.
 * 2. Pivots within `tolerancePct` of a cluster's mean merge into one level;
 *    the zone spans the cluster's min..max price.
 * 3. Levels are ranked by touches (then recency); each is classified relative
 *    to the latest close: below = support, above = resistance.
 */
export function detectLevels(
  bars: Bar[],
  opts: { window?: number; tolerancePct?: number; max?: number } = {},
): Level[] {
  const n = bars.length;
  if (n < 3) return [];
  const window = opts.window ?? (n < 30 ? 1 : n < 120 ? 2 : 4);
  const max = opts.max ?? 6;
  const lo = Math.min(...bars.map((b) => b.low));
  const hi = Math.max(...bars.map((b) => b.high));
  const span = hi - lo || Math.abs(hi) || 1;
  const mid = Math.max(Math.abs((hi + lo) / 2), span);
  const tol = ((opts.tolerancePct ?? (n < 30 ? 6 : 2.5)) / 100) * mid;

  const pivots: Pivot[] = [];
  for (let i = 0; i < n; i++) {
    const w = i < window || i >= n - window ? Math.max(1, Math.floor(window / 2)) : window;
    const from = Math.max(0, i - w);
    const to = Math.min(n - 1, i + w);
    let isHigh = true;
    let isLow = true;
    for (let j = from; j <= to; j++) {
      if (j === i) continue;
      if (bars[j].high > bars[i].high) isHigh = false;
      if (bars[j].low < bars[i].low) isLow = false;
    }
    if (isHigh) pivots.push({ price: bars[i].high, index: i });
    if (isLow) pivots.push({ price: bars[i].low, index: i });
  }

  pivots.sort((a, b) => a.price - b.price);
  const clusters: Pivot[][] = [];
  for (const p of pivots) {
    const last = clusters[clusters.length - 1];
    if (last) {
      const mean = last.reduce((s, q) => s + q.price, 0) / last.length;
      if (Math.abs(p.price - mean) <= tol) {
        last.push(p);
        continue;
      }
    }
    clusters.push([p]);
  }

  const lastClose = bars[n - 1].close;
  const minBand = tol * 0.15;
  return clusters
    .map((c) => {
      const prices = c.map((p) => p.price);
      const price = prices.reduce((s, v) => s + v, 0) / c.length;
      const band = Math.max((Math.max(...prices) - Math.min(...prices)) / 2, minBand);
      const recency = Math.max(...c.map((p) => p.index));
      return { price, band, touches: c.length, recency };
    })
    .sort((a, b) => b.touches - a.touches || b.recency - a.recency)
    .slice(0, max)
    .sort((a, b) => b.price - a.price)
    .map((c, i) => ({
      id: `auto-${i}`,
      price: round(c.price),
      band: round(c.band),
      kind: c.price <= lastClose ? 'support' : 'resistance',
      source: 'auto',
      touches: c.touches,
    }));
}

export const round = (v: number) => Math.round(v * 100) / 100;
