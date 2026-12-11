import { useState } from 'react';
import type { Level, LevelKind } from '../types';
import type { LevelState } from '../lib/store';
import { uid } from '../lib/random';
import { round } from '../lib/levels';
import { fmtNum, fmtPct } from '../lib/format';

interface Props {
  auto: Level[];
  state: LevelState;
  onChange: (s: LevelState) => void;
  lastPrice?: number;
  /** label for the value unit, e.g. "GMP ₹" */
  unit: string;
  defaultBand: number;
  addMode: boolean;
  /** custom distance (in %) from the latest value; defaults to % of the latest value */
  distance?: (price: number) => number | undefined;
  distanceLabel?: string;
  setAddMode: (v: boolean) => void;
  disabled?: boolean;
}

export default function LevelsPanel({ auto, state, onChange, lastPrice, unit, defaultBand, addMode, setAddMode, distance, distanceLabel = 'Dist.', disabled }: Props) {
  const [draftPrice, setDraftPrice] = useState('');
  const manual = state.manual;
  const update = (id: string, patch: Partial<Level>) =>
    onChange({ ...state, manual: manual.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const remove = (id: string) => onChange({ ...state, manual: manual.filter((l) => l.id !== id) });
  const add = (price: number, kind?: LevelKind, band = defaultBand, label = '') =>
    onChange({
      ...state,
      manual: [
        ...manual,
        { id: uid(), price: round(price), band: round(band), label, source: 'manual', kind: kind ?? (lastPrice != null && price > lastPrice ? 'resistance' : 'support') },
      ],
    });

  const dist = (price: number) => distance ? distance(price) : (lastPrice ? ((price - lastPrice) / Math.abs(lastPrice || 1)) * 100 : undefined);

  return (
    <div className={`levels${disabled ? ' is-disabled' : ''}`}>
      <div className="levels-head">
        <div className="levels-title">Technical levels</div>
        <label className="switch">
          <input type="checkbox" checked={state.showAuto} onChange={(e) => onChange({ ...state, showAuto: e.target.checked })} />
          <span />
          Auto-detect
        </label>
      </div>

      <div className="levels-toolbar">
        <button className={`btn sm ${addMode ? 'primary' : ''}`} disabled={disabled} onClick={() => setAddMode(!addMode)} aria-pressed={addMode}>
          {addMode ? 'Cancel placing' : '＋ Place on chart'}
        </button>
        <form
          className="inline-add"
          onSubmit={(e) => {
            e.preventDefault();
            const v = parseFloat(draftPrice);
            if (isFinite(v)) { add(v); setDraftPrice(''); }
          }}
        >
          <input className="input sm mono" placeholder={`Add at ${unit}`} value={draftPrice} onChange={(e) => setDraftPrice(e.target.value)} inputMode="decimal" />
          <button className="btn sm" type="submit" disabled={!draftPrice}>Add</button>
        </form>
        {manual.length > 0 && (
          <button className="btn sm ghost" onClick={() => onChange({ ...state, manual: [] })}>Clear manual</button>
        )}
      </div>

      <table className="levels-table">
        <thead>
          <tr><th>Type</th><th>Level</th><th>Zone ±</th><th>Label</th><th className="r">{distanceLabel}</th><th /></tr>
        </thead>
        <tbody>
          {manual.map((l) => (
            <tr key={l.id}>
              <td>
                <select className={`kind-select ${l.kind}`} value={l.kind} onChange={(e) => update(l.id, { kind: e.target.value as LevelKind })}>
                  <option value="support">S · Support</option>
                  <option value="resistance">R · Resistance</option>
                </select>
              </td>
              <td><NumInput value={l.price} onCommit={(v) => update(l.id, { price: v })} /></td>
              <td><NumInput value={l.band} min={0} onCommit={(v) => update(l.id, { band: Math.max(0, v) })} /></td>
              <td><input className="input xs" value={l.label ?? ''} placeholder="note" onChange={(e) => update(l.id, { label: e.target.value })} /></td>
              <td className="r mono muted">{fmtPct(dist(l.price))}</td>
              <td><button className="icon-btn" title="Remove level" aria-label="Remove level" onClick={() => remove(l.id)}>✕</button></td>
            </tr>
          ))}
          {state.showAuto && auto.map((l) => (
            <tr key={l.id} className="auto-row">
              <td><span className={`kind-tag ${l.kind}`}>{l.kind === 'support' ? 'S' : 'R'}</span> <span className="muted">auto</span></td>
              <td className="mono">{fmtNum(l.price)}</td>
              <td className="mono muted">{fmtNum(l.band)}</td>
              <td className="muted">{l.touches} touch{l.touches === 1 ? '' : 'es'}</td>
              <td className="r mono muted">{fmtPct(dist(l.price))}</td>
              <td>
                <button className="icon-btn" title="Pin as editable manual level" aria-label="Pin level" onClick={() => add(l.price, l.kind, l.band, `pinned ×${l.touches}`)}>⇪</button>
              </td>
            </tr>
          ))}
          {manual.length === 0 && (!state.showAuto || auto.length === 0) && (
            <tr><td colSpan={6} className="empty-row">No levels yet — place one on the chart or enable auto-detect.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function NumInput({ value, onCommit, min }: { value: number; onCommit: (v: number) => void; min?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      className="input xs mono"
      inputMode="decimal"
      min={min}
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const v = parseFloat(draft ?? '');
        if (draft != null && isFinite(v)) onCommit(round(v));
        setDraft(null);
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}
