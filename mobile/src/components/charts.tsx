import { useMemo, useState, type ReactNode } from 'react';
import { View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { Candle, Level } from '../types';
import { C, FONT } from '../theme';
import { Txt } from './ui';

export interface RefLine { price: number; label: string; color: string }

interface Base {
  height?: number;
  levels?: Level[];
  refLines?: RefLine[];
  /** y-axis label formatter */
  fmt?: (v: number) => string;
  /** tooltip content for the hovered index */
  tooltip: (i: number) => ReactNode;
  /** when set, a tap places a level at that price instead of scrubbing */
  onPickPrice?: (price: number) => void;
}

const AXIS_W = 48;
const PAD_T = 14;
const PAD_B = 22;

function niceTicks(lo: number, hi: number, n = 4) {
  const span = hi - lo || Math.abs(hi) || 1;
  const raw = span / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n + 1) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

const defaultFmt = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : Math.abs(v) < 10 && v % 1 ? v.toFixed(1) : `${Math.round(v)}`);

/** Shared frame: sizing, scales, grid, levels, ref lines, scrub/pick gestures, tooltip. */
function useFrame(width: number, height: number, lo0: number, hi0: number, n: number, levels: Level[], refs: RefLine[]) {
  return useMemo(() => {
    // include levels/refs that sit near the data so their labels are visible, but don't let a far-away ref squash the series
    const span0 = hi0 - lo0 || Math.abs(hi0) * 0.1 || 1;
    const near = [...levels.map((l) => l.price), ...refs.map((r) => r.price)].filter((p) => p > lo0 - span0 * 0.6 && p < hi0 + span0 * 0.6);
    let lo = Math.min(lo0, ...near);
    let hi = Math.max(hi0, ...near);
    const pad = (hi - lo || 1) * 0.08;
    lo -= pad;
    hi += pad;
    const plotW = Math.max(10, width - AXIS_W);
    const plotH = height - PAD_T - PAD_B;
    const x = (i: number) => (n <= 1 ? plotW / 2 : (i / (n - 1)) * (plotW - 12) + 6);
    const y = (v: number) => PAD_T + (1 - (v - lo) / (hi - lo)) * plotH;
    const inv = (py: number) => lo + (1 - (py - PAD_T) / plotH) * (hi - lo);
    return { lo, hi, plotW, plotH, x, y, inv, ticks: niceTicks(lo, hi) };
  }, [width, height, lo0, hi0, n, levels, refs]);
}

function Overlay({ f, levels, refs, fmt, width }: { f: ReturnType<typeof useFrame>; levels: Level[]; refs: RefLine[]; fmt: (v: number) => string; width: number }) {
  return (
    <G>
      {f.ticks.map((t) => (
        <G key={`t${t}`}>
          <Line x1={0} x2={f.plotW} y1={f.y(t)} y2={f.y(t)} stroke={C.chartGrid} strokeWidth={1} />
          <SvgText x={width - 4} y={f.y(t) + 4} fontSize={10} fill={C.text3} textAnchor="end" fontFamily={FONT.medium}>{fmt(t)}</SvgText>
        </G>
      ))}
      {levels.map((l) => {
        const col = l.kind === 'support' ? C.success : C.error;
        const yv = f.y(l.price);
        if (yv < 0 || yv > f.plotH + PAD_T + 4) return null;
        const top = f.y(l.price + l.band);
        const bot = f.y(l.price - l.band);
        return (
          <G key={l.id}>
            <Rect x={0} y={Math.min(top, bot)} width={f.plotW} height={Math.max(2, Math.abs(bot - top))} fill={col} opacity={l.source === 'manual' ? 0.14 : 0.08} />
            <Line x1={0} x2={f.plotW} y1={yv} y2={yv} stroke={col} strokeWidth={l.source === 'manual' ? 1.5 : 1} strokeDasharray={l.source === 'manual' ? undefined : '4 3'} />
            <Rect x={f.plotW + 2} y={yv - 8} width={AXIS_W - 4} height={16} rx={4} fill={col} />
            <SvgText x={f.plotW + AXIS_W / 2} y={yv + 3.5} fontSize={9.5} fill="#fff" textAnchor="middle" fontFamily={FONT.semibold}>
              {(l.kind === 'support' ? 'S ' : 'R ') + fmt(l.price)}
            </SvgText>
          </G>
        );
      })}
      {refs.map((r) => {
        const yv = f.y(r.price);
        if (yv < PAD_T - 2 || yv > f.plotH + PAD_T + 2) return null;
        return (
          <G key={r.label}>
            <Line x1={0} x2={f.plotW} y1={yv} y2={yv} stroke={r.color} strokeWidth={1} strokeDasharray="2 3" />
            <SvgText x={6} y={yv - 4} fontSize={10} fill={r.color} fontFamily={FONT.semibold}>{r.label}</SvgText>
          </G>
        );
      })}
    </G>
  );
}

function useScrub(n: number, f: ReturnType<typeof useFrame>, onPickPrice?: (p: number) => void) {
  const [hover, setHover] = useState<number | null>(null);
  const at = (e: GestureResponderEvent) => {
    const px = e.nativeEvent.locationX;
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(f.x(i) - px);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  };
  const handlers = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => !!onPickPrice,
    onResponderGrant: (e: GestureResponderEvent) => {
      if (onPickPrice) {
        const p = f.inv(e.nativeEvent.locationY);
        if (isFinite(p)) onPickPrice(p);
        return;
      }
      setHover(at(e));
    },
    onResponderMove: (e: GestureResponderEvent) => !onPickPrice && setHover(at(e)),
    onResponderRelease: () => setHover(null),
    onResponderTerminate: () => setHover(null),
  };
  return { hover, handlers };
}

const TT_H = 40;
/** stop drag-to-scrub from selecting SVG label text on web */
const noSelect = { userSelect: 'none' } as object;
function Tooltip({ children }: { children: ReactNode }) {
  return (
    <View pointerEvents="none" style={{ height: TT_H, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', columnGap: 10, rowGap: 0, paddingHorizontal: 8, overflow: 'hidden' }}>
      {children}
    </View>
  );
}

/* ---------------- Line (GMP quotes) ---------------- */

export function LineChart({ values, height = 300, levels = [], refLines = [], fmt = defaultFmt, tooltip, onPickPrice, color = C.primary, stepped = true }: Base & { values: number[]; color?: string; stepped?: boolean }) {
  const [w, setW] = useState(0);
  const n = values.length;
  const ch = height - TT_H;
  const lo0 = n ? Math.min(...values) : 0;
  const hi0 = n ? Math.max(...values) : 1;
  const f = useFrame(w, ch, lo0, hi0, n, levels, refLines);
  const { hover, handlers } = useScrub(n, f, onPickPrice);

  const path = useMemo(() => {
    if (!n || !w) return '';
    let d = `M${f.x(0)},${f.y(values[0])}`;
    for (let i = 1; i < n; i++) d += stepped ? `H${f.x(i)}V${f.y(values[i])}` : `L${f.x(i)},${f.y(values[i])}`;
    return d;
  }, [values, f, n, w, stepped]);
  const area = path ? `${path}V${f.plotH + PAD_T}H${f.x(0)}Z` : '';
  const hi = hover ?? n - 1;

  return (
    <View style={[{ height }, noSelect]}>
      <Tooltip>{n > 0 ? tooltip(hi) : null}</Tooltip>
      <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ height: ch }} {...handlers}>
      {w > 0 && (
        <Svg width={w} height={ch}>
          <Defs>
            <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.16} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Overlay f={f} levels={levels} refs={refLines} fmt={fmt} width={w} />
          <Path d={area} fill="url(#area)" />
          <Path d={path} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" />
          {n > 0 && (
            <G>
              {hover != null && <Line x1={f.x(hi)} x2={f.x(hi)} y1={PAD_T} y2={f.plotH + PAD_T} stroke={C.text3} strokeDasharray="3 3" />}
              <Circle cx={f.x(hi)} cy={f.y(values[hi])} color={color} />
            </G>
          )}
        </Svg>
      )}
      </View>
    </View>
  );
}

function Circle({ cx, cy, color }: { cx: number; cy: number; color: string }) {
  return (
    <G>
      <Rect x={cx - 6} y={cy - 6} width={12} height={12} rx={6} fill="#fff" />
      <Rect x={cx - 4} y={cy - 4} width={8} height={8} rx={4} fill={color} />
    </G>
  );
}

/* ---------------- Candles (post-listing price / daily GMP) ---------------- */

export function CandleChart({ candles, height = 320, levels = [], refLines = [], fmt = defaultFmt, tooltip, onPickPrice, volume = true }: Base & { candles: Candle[]; volume?: boolean }) {
  const [w, setW] = useState(0);
  const n = candles.length;
  const lo0 = n ? Math.min(...candles.map((c) => c.l)) : 0;
  const hi0 = n ? Math.max(...candles.map((c) => c.h)) : 1;
  const volH = volume ? 36 : 0;
  const ch = height - TT_H;
  const f = useFrame(w, ch - volH, lo0, hi0, n, levels, refLines);
  const { hover, handlers } = useScrub(n, f, onPickPrice);
  const maxV = volume ? Math.max(1, ...candles.map((c) => c.v)) : 1;
  const bw = Math.max(1.5, Math.min(10, ((f.plotW - 12) / Math.max(1, n)) * 0.68));
  const hi = hover ?? n - 1;

  return (
    <View style={[{ height }, noSelect]}>
      <Tooltip>{n > 0 ? tooltip(hi) : null}</Tooltip>
      <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ height: ch }} {...handlers}>
      {w > 0 && (
        <Svg width={w} height={ch}>
          <Overlay f={f} levels={levels} refs={refLines} fmt={fmt} width={w} />
          {candles.map((c, i) => {
            const up = c.c >= c.o;
            const col = up ? C.success : C.error;
            const x = f.x(i);
            const top = f.y(Math.max(c.o, c.c));
            const bot = f.y(Math.min(c.o, c.c));
            return (
              <G key={c.t} opacity={hover == null || hover === i ? 1 : 0.55}>
                <Line x1={x} x2={x} y1={f.y(c.h)} y2={f.y(c.l)} stroke={col} strokeWidth={1} />
                <Rect x={x - bw / 2} y={top} width={bw} height={Math.max(1, bot - top)} fill={col} rx={bw > 4 ? 1 : 0} />
                {volume && <Rect x={x - bw / 2} y={ch - (c.v / maxV) * (volH - 6)} width={bw} height={(c.v / maxV) * (volH - 6)} fill={col} opacity={0.25} />}
              </G>
            );
          })}
          {hover != null && <Line x1={f.x(hi)} x2={f.x(hi)} y1={PAD_T} y2={ch} stroke={C.text3} strokeDasharray="3 3" />}
        </Svg>
      )}
      </View>
    </View>
  );
}

/** Small key/value pair for chart tooltips. */
export function TT({ k, v, color }: { k?: string; v: string; color?: string }) {
  return (
    <Txt v="caption" color={C.text2}>
      {k ? `${k} ` : ''}<Txt v="caption" color={color ?? C.text} style={{ fontFamily: FONT.semibold, fontVariant: ['tabular-nums'] }}>{v}</Txt>
    </Txt>
  );
}

/* ---------------- Sparkline ---------------- */

export function Sparkline({ values, width = 84, height = 32, color = C.primary }: { values: number[]; width?: number; height?: number; color?: string }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const sp = hi - lo || 1;
  const x = (i: number) => 2 + (i / (values.length - 1)) * (width - 4);
  const y = (v: number) => 3 + (1 - (v - lo) / sp) * (height - 6);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={color} strokeWidth={1.8} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Rect x={x(values.length - 1) - 2.5} y={y(values[values.length - 1]) - 2.5} width={5} height={5} rx={2.5} fill={color} />
    </Svg>
  );
}
