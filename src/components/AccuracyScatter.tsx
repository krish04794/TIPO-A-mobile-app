import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { IpoSummary } from '../types';
import { fmtDate, fmtPct } from '../lib/format';
import { COLORS } from '../theme';

interface Pt { ipo: IpoSummary; x: number; y: number }

/** Final GMP % (prediction) vs actual listing gain %, one dot per listed IPO; y = x is a perfect call. */
export default function AccuracyScatter({ ipos, height = 300 }: { ipos: IpoSummary[]; height?: number }) {
  const nav = useNavigate();
  const [hover, setHover] = useState<Pt | null>(null);
  const W = 560;
  const H = height;
  const m = { l: 44, r: 14, t: 14, b: 36 };

  const pts: Pt[] = useMemo(
    () => ipos.filter((i) => i.status === 'listed' && i.gmpPct != null && i.listingGainPct != null).map((ipo) => ({ ipo, x: ipo.gmpPct!, y: ipo.listingGainPct! })),
    [ipos],
  );

  const { lo, hi, ticks } = useMemo(() => {
    const vals = pts.flatMap((p) => [p.x, p.y]);
    const lo0 = Math.min(-10, ...vals);
    const hi0 = Math.max(20, ...vals);
    const step = hi0 - lo0 > 150 ? 50 : hi0 - lo0 > 60 ? 20 : 10;
    const lo = Math.floor(lo0 / step) * step;
    const hi = Math.ceil(hi0 / step) * step;
    const ticks: number[] = [];
    for (let v = lo; v <= hi; v += step) ticks.push(v);
    return { lo, hi, ticks };
  }, [pts]);

  const sx = (v: number) => m.l + ((v - lo) / (hi - lo)) * (W - m.l - m.r);
  const sy = (v: number) => H - m.b - ((v - lo) / (hi - lo)) * (H - m.t - m.b);

  if (pts.length < 3) return <div className="chart-empty" style={{ height }}><p>Not enough listed IPOs with GMP data yet.</p></div>;

  return (
    <div className="scatter">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Scatter of final GMP percent versus actual listing gain percent">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={sy(t)} y2={sy(t)} stroke={t === 0 ? COLORS.axisLine : COLORS.grid} />
            <line y1={m.t} y2={H - m.b} x1={sx(t)} x2={sx(t)} stroke={t === 0 ? COLORS.axisLine : COLORS.grid} />
            <text x={m.l - 8} y={sy(t) + 3.5} textAnchor="end" className="ax">{t}%</text>
            <text x={sx(t)} y={H - m.b + 16} textAnchor="middle" className="ax">{t}%</text>
          </g>
        ))}
        <line x1={sx(lo)} y1={sy(lo)} x2={sx(hi)} y2={sy(hi)} stroke={COLORS.axis} strokeDasharray="4 4" strokeOpacity={0.7} />
        <text x={sx(hi) - 6} y={sy(hi) + 14} textAnchor="end" className="ax">GMP = listing</text>
        <text x={(W + m.l) / 2} y={H - 4} textAnchor="middle" className="ax-title">Final GMP % (prediction) →</text>
        <text x={12} y={(H - m.b + m.t) / 2} textAnchor="middle" className="ax-title" transform={`rotate(-90 12 ${(H - m.b + m.t) / 2})`}>Listing gain % →</text>
        {pts.map((p) => {
          const sme = p.ipo.sme;
          const cx = sx(p.x);
          const cy = sy(p.y);
          const on = hover?.ipo.id === p.ipo.id;
          const fill = sme ? COLORS.gmp : COLORS.accent;
          return (
            <g key={p.ipo.id} onMouseEnter={() => setHover(p)} onMouseLeave={() => setHover(null)} onClick={() => nav(`/ipo/${p.ipo.id}`)} style={{ cursor: 'pointer' }}>
              <circle cx={cx} cy={cy} r={12} fill="transparent" />
              {sme
                ? <rect x={cx - (on ? 5 : 4)} y={cy - (on ? 5 : 4)} width={on ? 10 : 8} height={on ? 10 : 8} rx={1.5} fill={fill} stroke={COLORS.surface} strokeWidth={2} />
                : <circle cx={cx} cy={cy} r={on ? 6 : 4.5} fill={fill} stroke={COLORS.surface} strokeWidth={2} />}
            </g>
          );
        })}
      </svg>
      <div className="legend-row">
        <span><i className="lg-dot" style={{ background: COLORS.accent }} />Mainboard</span>
        <span><i className="lg-sq" style={{ background: COLORS.gmp }} />SME</span>
        <span className="muted">Above the line: listed better than GMP implied</span>
      </div>
      {hover && (
        <div className="tooltip" style={{ left: `${(sx(hover.x) / W) * 100}%`, top: `${(sy(hover.y) / H) * 100}%` }}>
          <b>{hover.ipo.name}</b>
          <span>{fmtDate(hover.ipo.listingDate)} · {hover.ipo.sme ? 'SME' : 'Mainboard'}</span>
          <span>GMP <b className="mono">{fmtPct(hover.x)}</b> → Listed <b className="mono">{fmtPct(hover.y)}</b></span>
          <span>Miss <b className="mono">{fmtPct(hover.y - hover.x)}</b> pts</span>
        </div>
      )}
    </div>
  );
}
