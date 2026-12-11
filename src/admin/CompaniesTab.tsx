import { useMemo, useState } from 'react';
import { api, type AdminCompany, type Overview } from './api';
import type { Run } from './AdminApp';
import FinancialsEditor from './FinancialsEditor';

const fmtCr = (v: number | null) => (v == null ? '—' : `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr`);

export default function CompaniesTab({ data, run }: { data: Overview; run: Run }) {
  const [sector, setSector] = useState('all');
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<AdminCompany | 'new' | null>(null);
  const sectorName = (id: string | null) => data.sectors.find((s) => s.id === id)?.name ?? data.sectors.flatMap((s) => s.subSectors).find((s) => s.id === id)?.name ?? '—';

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return data.companies
      .filter((c) => sector === 'all' || c.sectorId === sector)
      .filter((c) => status === 'all' || c.dataStatus === status)
      .filter((c) => !s || c.name.toLowerCase().includes(s) || c.ticker.toLowerCase().includes(s));
  }, [data.companies, sector, status, q]);

  return (
    <div className="adm-section">
      <div className="adm-toolbar">
        <select className="input sm" value={sector} onChange={(e) => setSector(e.target.value)} aria-label="Filter by sector">
          <option value="all">All sectors</option>
          {data.sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select className="input sm" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by data status">
          <option value="all">Any data status</option><option value="ok">Verified</option><option value="pending">Pending</option><option value="not_found">Not found on source</option>
        </select>
        <input className="input sm" placeholder="Search name or ticker…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="spacer" />
        <button className="btn sm" onClick={() => run(() => api('/companies/refresh-all', { method: 'POST' }), 'Queued a refresh of all companies')}>Refresh all financials</button>
        <button className="btn primary sm" onClick={() => setEditing('new')}>＋ Add company</button>
      </div>
      <div className="card table-scroll">
        <table className="data-table">
          <thead><tr><th>Company</th><th>Symbol</th><th>Sector › sub-sector</th><th>Data</th><th className="r">Market cap</th><th>Updated</th><th /></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td><b>{c.name}</b>{c.name !== c.seedName && <div className="muted small">{c.seedName}</div>}</td>
                <td className="mono">{c.exchange}: {c.ticker}</td>
                <td className="small">{sectorName(c.sectorId)}<div className="muted">{c.subSectorId ? sectorName(c.subSectorId) : 'No sub-sector'}</div></td>
                <td>
                  <span className={`badge ${c.dataStatus === 'ok' ? 'ok' : c.dataStatus === 'not_found' ? 'warn' : ''}`}><i />{c.dataStatus === 'ok' ? 'Verified' : c.dataStatus === 'not_found' ? 'Not found' : 'Pending'}</span>
                </td>
                <td className="r mono">{fmtCr(c.marketCap)}</td>
                <td className="small muted">{c.lastUpdated ? new Date(c.lastUpdated).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</td>
                <td className="r nowrap">
                  <button className="btn sm ghost" onClick={() => run(() => api(`/companies/${c.id}/refresh`, { method: 'POST' }), `Refreshed ${c.ticker}`)}>Refresh</button>
                  <button className="btn sm" onClick={() => setEditing(c)}>Edit</button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="empty-row">No companies match.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="muted small">“Not found” means the symbol didn't resolve on the financial data source. Those companies are hidden from the app until the symbol is corrected.</p>
      {editing && <CompanyEditor key={editing === 'new' ? 'new' : editing.id} company={editing === 'new' ? null : editing} data={data} run={run} onClose={() => setEditing(null)} />}
    </div>
  );
}

function CompanyEditor({ company, data, run, onClose }: { company: AdminCompany | null; data: Overview; run: Run; onClose: () => void }) {
  const [name, setName] = useState(company?.seedName ?? '');
  const [ticker, setTicker] = useState(company?.ticker ?? '');
  const [exchange, setExchange] = useState(company?.exchange ?? 'NSE');
  const [sectorId, setSectorId] = useState(company?.sectorId ?? '');
  const [subSectorId, setSubSectorId] = useState(company?.subSectorId ?? '');
  const [logo, setLogo] = useState(company?.logo ?? '');
  const subs = data.sectors.find((s) => s.id === sectorId)?.subSectors ?? [];
  const body = { name: name.trim(), ticker: ticker.trim().toUpperCase(), exchange, sectorId, subSectorId: subSectorId || null, logo: logo.trim() || null };
  const save = () => run(
    () => (company ? api(`/companies/${company.id}`, { method: 'PUT', body }) : api('/companies', { method: 'POST', body })),
    company ? 'Company saved' : 'Company added — fetching its financials',
  ).then((ok) => ok && onClose());

  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-label={company ? `Edit ${company.name}` : 'Add company'}>
        <header className="drawer-head"><h3>{company ? company.name : 'Add listed company'}</h3><button className="icon-btn" onClick={onClose} aria-label="Close">✕</button></header>
        <div className="drawer-body">
          <section>
            <div className="grid2">
              <label className="field">Company name *<input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
              <label className="field">Logo URL<input className="input" value={logo} placeholder="optional" onChange={(e) => setLogo(e.target.value)} /></label>
              <label className="field">Exchange<select className="input" value={exchange} onChange={(e) => setExchange(e.target.value)}><option>NSE</option><option>BSE</option></select></label>
              <label className="field">Official ticker symbol *<input className="input mono" value={ticker} placeholder="e.g. TCS" onChange={(e) => setTicker(e.target.value.toUpperCase())} /></label>
              <label className="field">Sector *
                <select className="input" value={sectorId} onChange={(e) => { setSectorId(e.target.value); setSubSectorId(''); }}>
                  <option value="">— Select sector —</option>
                  {data.sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label className="field">Sub-sector
                <select className="input" value={subSectorId} disabled={!sectorId} onChange={(e) => setSubSectorId(e.target.value)}>
                  <option value="">— None —</option>
                  {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
            </div>
            <p className="muted small">Use the exact exchange symbol. Financials are fetched from Screener.in using it; a wrong symbol shows as “Not found”. Changing the symbol clears its auto-fetched financials and fetches them again.</p>
          </section>
          <div className="row-end">
            {company && <button className="btn danger" onClick={() => confirm(`Delete ${company.name} and its financial records?`) && run(() => api(`/companies/${company.id}`, { method: 'DELETE' }), 'Company deleted').then((ok) => ok && onClose())}>Delete</button>}
            <span className="spacer" />
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn primary" disabled={!name.trim() || !ticker.trim() || !sectorId} onClick={save}>{company ? 'Save changes' : 'Add company'}</button>
          </div>
          {company && <section><FinancialsEditor entity="company" refId={company.id} run={run} /></section>}
        </div>
      </aside>
    </div>
  );
}
