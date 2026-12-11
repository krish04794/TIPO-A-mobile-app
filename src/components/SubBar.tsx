import { fmtX } from '../lib/format';

/** Subscription multiple on a log scale (1× … 100×+), with the 1× fully-subscribed mark. */
export default function SubBar({ value }: { value?: number | null }) {
  if (value == null) return <span className="muted small">—</span>;
  const w = Math.min(100, Math.max(2, (Math.log10(Math.max(value, 0.01)) + 1) / 3 * 100));
  return (
    <div className="subbar" title={`Subscribed ${fmtX(value)}`}>
      <div className="subbar-track"><div className={`subbar-fill${value >= 1 ? ' full' : ''}`} style={{ width: `${w}%` }} /><i style={{ left: '33.3%' }} /></div>
      <span className="mono">{fmtX(value)}</span>
    </div>
  );
}
