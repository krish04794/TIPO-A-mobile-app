import { useEffect, useMemo, useState } from 'react';
import type { SeriesMarker, Time } from 'lightweight-charts';
import type { IpoDetail, Level } from '../types';
import { useLevels } from '../lib/store';
import { detectLevels, round } from '../lib/levels';
import { ticksToDaily } from '../lib/market';
import { fmtDate, fmtDateTime, fmtPct, fmtPrice, fmtSigned, isoToSec, secToIso } from '../lib/format';
import { COLORS } from '../theme';
import { uid } from '../lib/random';
import TradingChart, { type RefLine } from './TradingChart';
import LevelsPanel from './LevelsPanel';
import Segmented from './Segmented';

export type GmpMode = 'abs' | 'pct' | 'implied';
type Range = 'ALL' | 'SUB' | '7D' | '3D' | '1D';
type View = 'line' | 'candle';

/** Converters between stored GMP ₹ and the active display unit. */
export const gmpView = (issue: number, mode: GmpMode) => ({
  to: (v: number) => (mode === 'pct' ? (v / issue) * 100 : mode === 'implied' ? issue + v : v),
  from: (v: number) => (mode === 'pct' ? (v / 100) * issue : mode === 'implied' ? v - issue : v),
  scale: (b: number) => (mode === 'pct' ? (b / issue) * 100 : b),
  unscale: (b: number) => (mode === 'pct' ? (b / 100) * issue : b),
});

interface Props {
  ipo: IpoDetail;
  listingOpen?: number | null;
  onLevels: (levels: Level[]) => void; // implied-price levels for the confluence table
}

export default function GmpPanel({ ipo, listingOpen, onLevels }: Props) {
  const issue = ipo.issuePrice || ipo.priceHigh || 1;
  const [mode, setMode] = useState<GmpMode>('abs');
  const [range, setRange] = useState<Range>('ALL');
  const [view, setView] = useState<View>('line');
  const [addMode, setAddMode] = useState(false);
  const [lv, setLv] = useLevels(ipo.id, 'gmp');
  const vw = gmpView(issue, mode);
  useEscape(addMode, () => setAddMode(false));

  const ticks = useMemo(() => {
    const all = ipo.ticks;
    if (!all.length || range === 'ALL') return all;
    const last = all[all.length - 1].t;
    if (range === 'SUB') {
      const from = ipo.openDate ? isoToSec(ipo.openDate) : 0;
      const to = ipo.closeDate ? isoToSec(ipo.closeDate) + 86399 : Infinity;
      return all.filter((p) => p.t >= from && p.t <= to);
    }
    const days = range === '7D' ? 7 : range === '3D' ? 3 : 1;
    return all.filter((p) => p.t > last - days * 86400);
  }, [ipo.ticks, range, ipo.openDate, ipo.closeDate]);

  const daily = useMemo(() => ticksToDaily(ticks), [ticks]);
  const line = useMemo(() => ticks.map((p) => ({ t: p.t, value: vw.to(p.gmp) })), [ticks, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const candles = useMemo(
    () => daily.map((c) => ({ ...c, o: vw.to(c.o), h: vw.to(c.h), l: vw.to(c.l), c: vw.to(c.c) })),
    [daily, mode], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // detect in GMP ₹ so all units agree, then convert for display
  const autoRaw = useMemo(
    () => (view === 'candle'
      ? detectLevels(daily.map((c) => ({ high: c.h, low: c.l, close: c.c })))
      : detectLevels(ticks.map((p) => ({ high: p.gmp, low: p.gmp, close: p.gmp })))),
    [ticks, daily, view],
  );
  const convert = (l: Level): Level => ({ ...l, price: round(vw.to(l.price)), band: round(vw.scale(l.band)) });
  const auto = useMemo(() => autoRaw.map(convert), [autoRaw, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const manualView = useMemo(() => lv.manual.map(convert), [lv.manual, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => [...manualView, ...(lv.showAuto ? auto : [])], [manualView, auto, lv.showAuto]);

  useEffect(() => {
    const implied = gmpView(issue, 'implied');
    onLevels([...lv.manual, ...(lv.showAuto ? autoRaw : [])].map((l) => ({ ...l, price: implied.to(l.price) })));
  }, [lv, autoRaw, issue]); // eslint-disable-line react-hooks/exhaustive-deps

  const refLines: RefLine[] = useMemo(() => {
    if (mode === 'implied') {
      const r: RefLine[] = [{ price: issue, title: 'Issue', color: COLORS.ref }];
      if (listingOpen) r.push({ price: listingOpen, title: 'Listed at', color: COLORS.accent });
      return r;
    }
    return [{ price: 0, title: 'Issue', color: COLORS.ref }];
  }, [mode, issue, listingOpen]);

  const markers = useMemo(() => {
    const m: SeriesMarker<Time>[] = [];
    const times = view === 'candle' ? daily.map((c) => c.t) : ticks.map((p) => p.t);
    const at = (iso?: string | null) => (iso ? times.find((t) => t >= isoToSec(iso)) : undefined);
    const add = (iso: string | null | undefined, text: string) => {
      const t = at(iso);
      if (t != null && t < isoToSec(iso!) + 86400) m.push({ time: t as Time, position: 'belowBar', color: COLORS.axis, shape: 'circle', size: 0.4, text });
    };
    add(ipo.openDate, 'Opens');
    add(ipo.closeDate, 'Closes');
    add(ipo.allotmentDate, 'Allotment');
    return m.sort((a, b) => (a.time as number) - (b.time as number));
  }, [ticks, daily, view, ipo.openDate, ipo.closeDate, ipo.allotmentDate]);

  const lastTick = ticks[ticks.length - 1];
  const unitLabel = mode === 'pct' ? 'GMP %' : mode === 'implied' ? 'price ₹' : 'GMP ₹';
  const band = Math.max(0.5, issue * 0.004);

  return (
    <section className="card chart-card">
      <header className="card-head">
        <div>
          <div className="eyebrow">Pre-listing · Grey market</div>
          <h2 className="card-title">GMP movement</h2>
        </div>
        <div className="card-actions">
          {ipo.ticks.length > 0 && (
            <span className="live-chip" title={`Source updated ${ipo.sourceUpdated ?? ''}`}>
              <i className={ipo.status === 'listed' ? 'off' : ''} />{ipo.status === 'listed' ? 'Final' : 'Live'} · {ipo.ticks.length} quotes
            </span>
          )}
        </div>
      </header>

      <div className="toolbar">
        <Segmented value={range} onChange={setRange} label="GMP time range"
          options={[['ALL', 'All'], ['SUB', 'Bidding'], ['7D', '7D'], ['3D', '3D'], ['1D', '1D']]} />
        <div className="toolbar-group">
          <Segmented value={view} onChange={setView} label="Chart type" options={[['line', 'Quotes'], ['candle', 'Daily OHLC']]} />
          <Segmented value={mode} onChange={setMode} label="GMP unit" options={[['abs', '₹'], ['pct', '%'], ['implied', 'Implied']]} />
        </div>
      </div>

      {ipo.ticks.length === 0 ? (
        <div className="chart-empty" style={{ height: 400 }}>
          <div className="empty-ring">₹</div>
          <div className="empty-title">No grey-market quotes yet</div>
          <p>Dealers usually start quoting a premium a few days before the issue opens{ipo.openDate ? ` (${fmtDate(ipo.openDate)})` : ''}. This chart fills in live as quotes arrive.</p>
        </div>
      ) : ticks.length === 0 ? (
        <div className="chart-empty" style={{ height: 400 }}><p>No GMP quotes fall in this range.</p></div>
      ) : (
        <TradingChart
          kind={view}
          line={line}
          candles={candles}
          intraday={view === 'line'}
          levels={shown}
          refLines={refLines}
          markers={markers}
          addMode={addMode}
          lineColor={COLORS.gmp}
          fitKey={`${ipo.id}-${range}-${view}`}
          onPick={(v) => {
            setLv({ ...lv, manual: [...lv.manual, { id: uid(), price: round(vw.from(v)), band: round(band), source: 'manual', kind: lastTick && vw.from(v) > lastTick.gmp ? 'resistance' : 'support' }] });
            setAddMode(false);
          }}
          legend={(i) => {
            if (view === 'candle') {
              const c = daily[i];
              if (!c) return null;
              return (
                <>
                  <span className="lg-date">{fmtDate(secToIso(c.t))}</span>
                  <span>O <b>{fmtSigned(c.o)}</b></span><span>H <b>{fmtSigned(c.h)}</b></span>
                  <span>L <b>{fmtSigned(c.l)}</b></span><span>C <b>{fmtSigned(c.c)}</b></span>
                  <span className="muted">{c.v} quotes</span>
                </>
              );
            }
            const p = ticks[i];
            if (!p) return null;
            return (
              <>
                <span className="lg-date">{fmtDateTime(p.t)} IST</span>
                <span><i className="sw" style={{ background: COLORS.gmp }} />GMP <b>{fmtSigned(p.gmp)}</b></span>
                <span><b>{fmtPct((p.gmp / issue) * 100)}</b></span>
                <span className="muted">Implied <b>{fmtPrice(issue + p.gmp)}</b></span>
              </>
            );
          }}
        />
      )}

      <LevelsPanel
        auto={auto}
        state={{ ...lv, manual: manualView }}
        onChange={(s) => setLv({ showAuto: s.showAuto, manual: s.manual.map((l) => ({ ...l, price: round(vw.from(l.price)), band: round(vw.unscale(l.band)) })) })}
        lastPrice={lastTick ? vw.to(lastTick.gmp) : undefined}
        unit={unitLabel}
        defaultBand={round(vw.scale(band))}
        addMode={addMode}
        setAddMode={setAddMode}
        distance={lastTick ? (v) => ((vw.from(v) - lastTick.gmp) / issue) * 100 : undefined}
        distanceLabel="Δ % of issue"
        disabled={ipo.ticks.length === 0}
      />
    </section>
  );
}

export function useEscape(active: boolean, fn: () => void) {
  useEffect(() => {
    if (!active) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && fn();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
}
