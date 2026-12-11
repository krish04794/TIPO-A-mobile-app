import { useCallback, useEffect, useState } from 'react';
import { api, METRIC_FIELDS, type FinRecord } from './api';
import type { Run } from './AdminApp';

const blank = { periodEnd: '', annual: true, periodLabel: '', statement: '', source: '', sourceUrl: '', metrics: {} as Record<string, string> };

/** Financial records for one company or IPO. Auto-fetched records are read-only; admin records override them for the same period. */
export default function FinancialsEditor({ entity, refId, run }: { entity: 'company' | 'ipo'; refId: string; run: Run }) {
  const [rows, setRows] = useState<FinRecord[] | null>(null);
  const [form, setForm] = useState<typeof blank | null>(null);
  const [err, setErr] = useState('');

  const load = useCallback(() => api<FinRecord[]>(`/financials/${entity}/${refId}`).then(setRows).catch((e) => setErr(e.message)), [entity, refId]);
  useEffect(() => { load(); }, [load]);

  const edit = (r?: FinRecord) => setForm(r ? {
    periodEnd: r.periodEnd ?? '', annual: r.annual, periodLabel: r.periodLabel, statement: r.statement, source: r.origin === 'admin' ? r.source : '',
    sourceUrl: r.origin === 'admin' ? r.sourceUrl ?? '' : '', metrics: Object.fromEntries(Object.entries(r.metrics).map(([k, v]) => [k, v == null ? '' : String(v)])),
  } : { ...blank, metrics: {} });

  const save = async () => {
    if (!form) return;
    const ok = await run(() => api(`/financials/${entity}/${refId}`, { method: 'PUT', body: form }), 'Financial record saved');
    if (ok) { setForm(null); load(); }
  };

  return (
    <div className="fin">
      <div className="fin-head">
        <h4>Financial records</h4>
        <button className="btn sm" onClick={() => edit()}>＋ Add record</button>
      </div>
      {err && <p className="neg small">{err}</p>}
      {!rows ? <p className="muted small">Loading…</p> : rows.length === 0 ? <p className="muted small">No financial records yet.</p> : (
        <table className="data-table compact">
          <thead><tr><th>Period</th><th>Origin</th><th>Source</th><th className="r">Metrics</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r._id}>
                <td><b>{r.periodLabel}</b><div className="muted small">{r.statement}</div></td>
                <td><span className={`badge ${r.origin === 'admin' ? 'ok' : ''}`}><i />{r.origin === 'admin' ? 'Admin' : 'Auto'}</span></td>
                <td className="small">{r.source}</td>
                <td className="r mono small">{Object.values(r.metrics).filter((v) => v != null).length}</td>
                <td className="r nowrap">
                  <button className="btn sm ghost" onClick={() => edit(r)}>{r.origin === 'admin' ? 'Edit' : 'Override'}</button>
                  {r.origin === 'admin' && (
                    <button className="btn sm ghost danger" onClick={async () => { if (confirm('Delete this admin record?')) { await run(() => api(`/financials/${entity}/${refId}/${encodeURIComponent(r.period)}`, { method: 'DELETE' }), 'Record deleted'); load(); } }}>Delete</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {form && (
        <div className="fin-form">
          <div className="grid3">
            <label className="field">Period end date *<input className="input" type="date" value={form.periodEnd} onChange={(e) => setForm({ ...form, periodEnd: e.target.value })} /></label>
            <label className="field">Label<input className="input" value={form.periodLabel} placeholder="e.g. FY2026" onChange={(e) => setForm({ ...form, periodLabel: e.target.value })} /></label>
            <label className="field">Statement<input className="input" value={form.statement} placeholder="Consolidated / Standalone / Restated" onChange={(e) => setForm({ ...form, statement: e.target.value })} /></label>
            <label className="field">Source *<input className="input" value={form.source} placeholder="e.g. RHP p.312, Annual report FY26" onChange={(e) => setForm({ ...form, source: e.target.value })} /></label>
            <label className="field">Source URL<input className="input" value={form.sourceUrl} placeholder="https://…" onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })} /></label>
            <label className="field check"><input type="checkbox" checked={form.annual} onChange={(e) => setForm({ ...form, annual: e.target.checked })} /> Full financial year</label>
          </div>
          <div className="grid4">
            {METRIC_FIELDS.map(([k, l]) => (
              <label key={k} className="field">{l}
                <input className="input mono" inputMode="decimal" value={form.metrics[k] ?? ''} onChange={(e) => setForm({ ...form, metrics: { ...form.metrics, [k]: e.target.value } })} />
              </label>
            ))}
          </div>
          <p className="muted small">Enter only figures you have from the stated source. Leave a field empty when it isn't reported; it will show as N/A.</p>
          <div className="row-end">
            <button className="btn" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn primary" disabled={!form.periodEnd || !form.source.trim()} onClick={save}>Save record</button>
          </div>
        </div>
      )}
    </div>
  );
}
