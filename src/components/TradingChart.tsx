import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type MouseEventParams,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { Candle, Level } from '../types';
import { COLORS } from '../theme';

export interface RefLine {
  price: number;
  title: string;
  color: string;
}

export interface LinePoint {
  t: number;
  value: number;
}

interface Props {
  kind: 'line' | 'candle';
  line?: LinePoint[];
  candles?: Candle[];
  /** show volume histogram under candles */
  volume?: boolean;
  intraday?: boolean;
  levels: Level[];
  refLines?: RefLine[];
  markers?: SeriesMarker<Time>[];
  addMode?: boolean;
  onPick?: (price: number) => void;
  lineColor?: string;
  legend: (index: number) => ReactNode;
  watermark?: string;
  height?: number;
  /** changes when the dataset (not just its values) changes → refit the view */
  fitKey?: string;
}

const ts = (t: number) => t as UTCTimestamp;
const fmtAxis = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 });

export default function TradingChart(p: Props) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Line'> | ISeriesApi<'Candlestick'> | null>(null);
  const volRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const lines = useRef<IPriceLine[]>([]);
  const zoneEls = useRef(new Map<string, HTMLDivElement>());
  const zoneLayer = useRef<HTMLDivElement>(null);
  const levelsRef = useRef<Level[]>(p.levels);
  const pickRef = useRef(p.onPick);
  const addModeRef = useRef(p.addMode);
  const indexRef = useRef(new Map<number, number>());
  const countRef = useRef(0);
  const lastFit = useRef<string | undefined>(undefined);
  const [hover, setHover] = useState(-1);

  levelsRef.current = p.levels;
  pickRef.current = p.onPick;
  addModeRef.current = p.addMode;

  useEffect(() => {
    const chart = createChart(host.current!, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: COLORS.axis,
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        fontSize: 11,
      },
      grid: { vertLines: { color: COLORS.grid }, horzLines: { color: COLORS.grid } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: COLORS.crosshair, labelBackgroundColor: '#1d2840', style: LineStyle.Dashed },
        horzLine: { color: COLORS.crosshair, labelBackgroundColor: '#1d2840', style: LineStyle.Dashed },
      },
      rightPriceScale: { borderColor: COLORS.border, scaleMargins: { top: 0.14, bottom: p.kind === 'candle' && p.volume ? 0.24 : 0.1 } },
      timeScale: { borderColor: COLORS.border, minBarSpacing: 1.5, rightOffset: 4 },
      localization: { priceFormatter: fmtAxis },
      watermark: { visible: !!p.watermark, text: p.watermark ?? '', color: 'rgba(240,82,90,0.16)', fontSize: 28, fontStyle: '600' },
      handleScale: { axisPressedMouseMove: { time: true, price: true } },
    });
    chartRef.current = chart;

    if (p.kind === 'candle') {
      if (p.volume) {
        volRef.current = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false });
        chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
      }
      seriesRef.current = chart.addCandlestickSeries({
        upColor: COLORS.up, downColor: COLORS.down, borderVisible: false,
        wickUpColor: COLORS.up, wickDownColor: COLORS.down, priceLineVisible: true, priceLineStyle: LineStyle.Dotted,
      });
    } else {
      seriesRef.current = chart.addLineSeries({
        color: p.lineColor ?? COLORS.gmp, lineWidth: 2, priceLineVisible: true, priceLineStyle: LineStyle.Dotted,
        crosshairMarkerRadius: 5, crosshairMarkerBorderColor: COLORS.surface, crosshairMarkerBorderWidth: 2,
        lineType: 1, // step: a GMP quote holds until the next one
      });
    }

    const onMove = (e: MouseEventParams<Time>) => setHover(e.time != null ? indexRef.current.get(e.time as number) ?? -1 : -1);
    const onClick = (e: MouseEventParams<Time>) => {
      if (!addModeRef.current || !e.point || !seriesRef.current) return;
      const price = seriesRef.current.coordinateToPrice(e.point.y);
      if (price != null) pickRef.current?.(price as number);
    };
    chart.subscribeCrosshairMove(onMove);
    chart.subscribeClick(onClick);

    // keep zone overlays glued to the price scale while panning/zooming
    let raf = 0;
    const loop = () => {
      const s = seriesRef.current;
      if (s && zoneLayer.current) {
        zoneLayer.current.style.width = `${chart.timeScale().width()}px`;
        for (const l of levelsRef.current) {
          const z = zoneEls.current.get(l.id);
          if (!z) continue;
          const a = s.priceToCoordinate(l.price + l.band);
          const b = s.priceToCoordinate(l.price - l.band);
          if (a == null || b == null) { z.style.display = 'none'; continue; }
          z.style.display = 'block';
          z.style.top = `${Math.min(a, b)}px`;
          z.style.height = `${Math.max(2, Math.abs(b - a))}px`;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      volRef.current = null;
      lines.current = [];
      lastFit.current = undefined;
    };
  }, [p.kind, p.volume]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    chartRef.current?.applyOptions({ timeScale: { timeVisible: !!p.intraday, secondsVisible: false } });
  }, [p.intraday]);

  useEffect(() => {
    chartRef.current?.applyOptions({ watermark: { visible: !!p.watermark, text: p.watermark ?? '' } });
  }, [p.watermark]);

  // data
  useEffect(() => {
    const s = seriesRef.current;
    if (!s) return;
    const times: number[] = [];
    if (p.kind === 'candle') {
      const c = p.candles ?? [];
      c.forEach((x) => times.push(x.t));
      (s as ISeriesApi<'Candlestick'>).setData(c.map((x) => ({ time: ts(x.t), open: x.o, high: x.h, low: x.l, close: x.c })));
      volRef.current?.setData(c.map((x) => ({ time: ts(x.t), value: x.v, color: x.c >= x.o ? COLORS.upVol : COLORS.downVol })));
    } else {
      const l = p.line ?? [];
      l.forEach((x) => times.push(x.t));
      (s as ISeriesApi<'Line'>).setData(l.map((x) => ({ time: ts(x.t), value: x.value })));
    }
    indexRef.current = new Map(times.map((t, i) => [t, i]));
    countRef.current = times.length;
    s.setMarkers(p.markers ?? []);
    if (lastFit.current !== p.fitKey && times.length) {
      lastFit.current = p.fitKey;
      const n = times.length;
      chartRef.current?.timeScale().setVisibleLogicalRange({ from: -Math.max(1.5, n * 0.05), to: n - 1 + Math.max(3, n * 0.05) });
    }
  }, [p.kind, p.candles, p.line, p.markers, p.fitKey]);

  useEffect(() => {
    if (p.kind === 'line') seriesRef.current?.applyOptions({ color: p.lineColor ?? COLORS.gmp });
  }, [p.lineColor, p.kind]);

  // price lines for levels + reference lines
  useEffect(() => {
    const s = seriesRef.current;
    if (!s) return;
    lines.current.forEach((l) => s.removePriceLine(l));
    lines.current = [
      ...(p.refLines ?? []).map((r) =>
        s.createPriceLine({ price: r.price, color: r.color, lineWidth: 1, lineStyle: LineStyle.SparseDotted, axisLabelVisible: true, title: r.title }),
      ),
      ...p.levels.map((l) =>
        s.createPriceLine({
          price: l.price,
          color: l.kind === 'support' ? COLORS.support : COLORS.resistance,
          lineWidth: l.source === 'manual' ? 2 : 1,
          lineStyle: l.source === 'manual' ? LineStyle.Solid : LineStyle.Dashed,
          axisLabelVisible: true,
          title: `${l.kind === 'support' ? 'S' : 'R'}${l.label ? ' · ' + l.label : l.touches ? ' ×' + l.touches : ''}`,
        }),
      ),
    ];
  }, [p.levels, p.refLines, p.kind, p.volume]);

  const n = countRef.current || (p.kind === 'candle' ? p.candles?.length : p.line?.length) || 0;
  const idx = hover >= 0 ? hover : n - 1;

  return (
    <div className={`chart-wrap${p.addMode ? ' picking' : ''}`} style={{ height: p.height ?? 400 }}>
      <div ref={host} className="chart-host" />
      <div ref={zoneLayer} className="zone-layer" aria-hidden>
        {p.levels.filter((l) => l.band > 0).map((l) => (
          <div
            key={l.id}
            ref={(el) => { if (el) zoneEls.current.set(l.id, el); else zoneEls.current.delete(l.id); }}
            className={`zone ${l.kind} ${l.source}`}
          />
        ))}
      </div>
      {n > 0 && idx >= 0 && <div className="chart-legend">{p.legend(idx)}</div>}
      {p.addMode && <div className="pick-hint">Click the chart to drop a level · Esc to cancel</div>}
    </div>
  );
}
