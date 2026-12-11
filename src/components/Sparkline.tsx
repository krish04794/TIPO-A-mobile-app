import { COLORS } from '../theme';

/** Tiny GMP trend line for table rows; zero line shown when the series crosses it. */
export default function Sparkline({ values, width = 96, height = 28 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return <span className="muted small">—</span>;
  const min = Math.min(...values, 0);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = 3;
  const x = (i: number) => pad + (i / (values.length - 1)) * (width - pad * 2);
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return (
    <svg width={width} height={height} className="sparkline" role="img" aria-label={`GMP trend from ${values[0]} to ${values[values.length - 1]}`}>
      {min < 0 && <line x1={pad} x2={width - pad} y1={y(0)} y2={y(0)} stroke={COLORS.border} strokeDasharray="2 2" />}
      <path d={d} fill="none" stroke={COLORS.gmp} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={2.4} fill={COLORS.gmp} />
    </svg>
  );
}
