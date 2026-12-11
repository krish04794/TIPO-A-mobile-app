import { useState } from 'react';
import { api, type Overview, type Sector } from './api';
import type { Run } from './AdminApp';

const kw = (s: string) => s.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

export default function SectorsTab({ data, run }: { data: Overview; run: Run }) {
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="adm-section">
      <div className="adm-toolbar">
        <p className="muted small" style={{ margin: 0, flex: 1 }}>
          Keywords are matched against each IPO's NSE industry label (e.g. “Iron &amp; Steel”). The longest matching keyword wins, and sub-sector keywords are preferred. Editing keywords re-classifies all IPOs; admin overrides are kept.
        </p>
        <button className="btn sm" onClick={() => run(() => api('/reclassify', { method: 'POST' }), 'Re-classified all IPOs')}>Re-run classification</button>
        <button className="btn primary sm" onClick={() => setAdding(true)}>＋ Add sector</button>
      </div>
      {adding && <SectorForm title="New sector" onCancel={() => setAdding(false)} onSave={(b) => run(() => api('/sectors', { method: 'POST', body: b }), 'Sector added').then((ok) => ok && setAdding(false))} />}
      <div className="sector-list">
        {data.sectors.map((s) => (
          <SectorRow key={s.id} s={s} run={run} open={open === s.id} onToggle={() => setOpen(open === s.id ? null : s.id)} />
        ))}
      </div>
    </div>
  );
}

function SectorRow({ s, run, open, onToggle }: { s: Sector; run: Run; open: boolean; onToggle: () => void }) {
  const [editing, setEditing] = useState(false);
  const [addSub, setAddSub] = useState(false);
  const [editSub, setEditSub] = useState<string | null>(null);
  return (
    <div className="card sector-row">
      <div className="sector-head" onClick={onToggle} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onToggle()} aria-expanded={open}>
        <div>
          <b>{s.name}</b> <span className="mono muted small">{s.id}</span>
          <div className="muted small">{s.companyCount} companies · {s.ipoCount} pre-listing IPOs · {s.subSectors.length} sub-sectors</div>
        </div>
        <span className="muted">{open ? '▾' : '▸'}</span>
      </div>
      {open && (
        <div className="sector-body">
          {editing ? (
            <SectorForm title="Edit sector" initial={s} onCancel={() => setEditing(false)} onSave={(b) => run(() => api(`/sectors/${s.id}`, { method: 'PUT', body: b }), 'Sector saved').then((ok) => ok && setEditing(false))} />
          ) : (
            <div className="sector-info">
              <p className="small">{s.description || <span className="muted">No description</span>}</p>
              <p className="small"><span className="muted">Icon:</span> <span className="mono">{s.icon}</span> · <span className="muted">Keywords:</span> {s.keywords.join(', ') || '—'}</p>
              <div className="row-end">
                <button className="btn sm ghost danger" onClick={() => confirm(`Delete sector ${s.name}?`) && run(() => api(`/sectors/${s.id}`, { method: 'DELETE' }), 'Sector deleted')}>Delete</button>
                <button className="btn sm" onClick={() => setEditing(true)}>Edit sector</button>
              </div>
            </div>
          )}
          <table className="data-table compact">
            <thead><tr><th>Sub-sector</th><th>Keywords</th><th className="r">Companies</th><th /></tr></thead>
            <tbody>
              {s.subSectors.map((ss) => editSub === ss.id ? (
                <tr key={ss.id}><td colSpan={4}>
                  <SectorForm title={`Edit ${ss.name}`} initial={ss} sub onCancel={() => setEditSub(null)} onSave={(b) => run(() => api(`/sectors/${ss.id}`, { method: 'PUT', body: b }), 'Sub-sector saved').then((ok) => ok && setEditSub(null))} />
                </td></tr>
              ) : (
                <tr key={ss.id}>
                  <td><b>{ss.name}</b> <div className="mono muted small">{ss.id}</div></td>
                  <td className="small">{ss.keywords.join(', ')}</td>
                  <td className="r mono">{ss.companyCount}</td>
                  <td className="r nowrap">
                    <button className="btn sm ghost" onClick={() => setEditSub(ss.id)}>Edit</button>
                    <button className="btn sm ghost danger" onClick={() => confirm(`Delete sub-sector ${ss.name}?`) && run(() => api(`/sectors/${ss.id}`, { method: 'DELETE' }), 'Sub-sector deleted')}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {addSub ? (
            <SectorForm title={`New sub-sector in ${s.name}`} sub onCancel={() => setAddSub(false)} onSave={(b) => run(() => api('/sectors', { method: 'POST', body: { ...b, parentId: s.id } }), 'Sub-sector added').then((ok) => ok && setAddSub(false))} />
          ) : <button className="btn sm" onClick={() => setAddSub(true)}>＋ Add sub-sector</button>}
        </div>
      )}
    </div>
  );
}

function SectorForm({ title, initial, sub, onSave, onCancel }: {
  title: string; initial?: { name: string; description?: string; icon?: string; keywords: string[] }; sub?: boolean;
  onSave: (b: { name: string; description: string; icon: string; keywords: string[] }) => void; onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [icon, setIcon] = useState(initial?.icon ?? 'grid');
  const [keywords, setKeywords] = useState((initial?.keywords ?? []).join(', '));
  return (
    <div className="inline-form">
      <h4>{title}</h4>
      <div className="grid2">
        <label className="field">Name *<input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        {!sub && <label className="field">Icon (Feather name)<input className="input mono" value={icon} onChange={(e) => setIcon(e.target.value)} placeholder="e.g. briefcase, cpu, zap" /></label>}
      </div>
      {!sub && <label className="field">Description<textarea className="input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></label>}
      <label className="field">Classification keywords (comma-separated)<input className="input" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="e.g. iron & steel, ferro alloy" /></label>
      <div className="row-end">
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={!name.trim()} onClick={() => onSave({ name: name.trim(), description, icon, keywords: kw(keywords) })}>Save</button>
      </div>
    </div>
  );
}
