import { useMemo, useState } from 'react';
import { api, type AdminIpo, type Overview } from './api';
import type { Run } from './AdminApp';
import FinancialsEditor from './FinancialsEditor';

type Filter = 'active' | 'needs' | 'manual' | 'unpublished' | 'all';

export default function IposTab({ data, run }: { data: Overview; run: Run }) {
  const [filter, setFilter] = useState<Filter>('active');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return data.ipos
      .filter((i) => filter === 'all' || (filter === 'active' ? i.status !== 'listed' : filter === 'needs' ? !i.sectorId : filter === 'manual' ? i.source === 'manual' : !i.published))
      .filter((i) => !s || [i.name, i.companyName, i.industry, i.symbol, i.sectorName].some((x) => x?.toLowerCase().includes(s)));
  }, [data.ipos, filter, q]);
  const current = data.ipos.find((i) => i.id === editing) ?? null;

  return (
    <div className="adm-section">
      <div className="adm-toolbar">
        <div className="seg">
          {([['active', 'Pre-listing'], ['needs', 'Needs sector'], ['manual', 'Manual'], ['unpublished', 'Unpublished'], ['all', 'All']] as [Filter, string][]).map(([k, l]) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
          ))}
        </div>
        <input className="input sm" placeholder="Search IPOs…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn primary sm" onClick={() => setCreating(true)}>＋ Add IPO</button>
      </div>
      <p className="muted small">IPOs from the live feed are classified automatically from their NSE industry label. Set a sector here to override it. The mobile app picks up changes on its next refresh.</p>
      <div className="card table-scroll">
        <table className="data-table">
          <thead><tr><th>IPO</th><th>Board</th><th>Status</th><th>Feed industry</th><th>Sector › sub-sector</th><th>Symbol</th><th>Peers</th><th>Published</th><th /></tr></thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id}>
                <td><b>{i.name}</b><div className="muted small">{i.source === 'manual' ? 'Manual entry' : `Feed #${i.id}`}{i.listingDate ? ` · lists ${i.listingDate}` : ''}</div></td>
                <td>{i.board ?? '—'}</td>
                <td><span className={`status status-${i.status}`}><i />{i.status}</span></td>
                <td className="small">{i.industry ?? '—'}</td>
                <td>
                  {i.sectorId ? (<><div>{i.sectorName}</div><div className="muted small">{i.subSectorName ?? 'No sub-sector'} · <span className={i.classifiedBy === 'admin' ? 'pos' : ''}>{i.classifiedBy}</span></div></>)
                    : <span className="badge warn"><i />Needs sector</span>}
                </td>
                <td className="mono small">{i.symbol ?? <span className="muted">Not announced</span>}</td>
                <td className="small">{i.peers.length ? `${i.peers.length} curated` : '—'}{i.rhpPeers ? <div className="muted">{i.rhpPeers} in RHP</div> : null}</td>
                <td>{i.published ? 'Yes' : <span className="muted">No</span>}</td>
                <td className="r"><button className="btn sm" onClick={() => setEditing(i.id)}>Edit</button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={9} className="empty-row">No IPOs in this view.</td></tr>}
          </tbody>
        </table>
      </div>
      {current && <IpoEditor key={current.id} ipo={current} data={data} run={run} onClose={() => setEditing(null)} />}
      {creating && <CreateIpo data={data} run={run} onClose={() => setCreating(false)} />}
    </div>
  );
}

function SectorPicker({ data, sectorId, subSectorId, onChange }: { data: Overview; sectorId: string; subSectorId: string; onChange: (s: string, ss: string) => void }) {
  const subs = data.sectors.find((s) => s.id === sectorId)?.subSectors ?? [];
  return (
    <div className="grid2">
      <label className="field">Primary sector *
        <select className="input" value={sectorId} onChange={(e) => onChange(e.target.value, '')}>
          <option value="">— Select sector —</option>
          {data.sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label className="field">Sub-sector
        <select className="input" value={subSectorId} disabled={!sectorId} onChange={(e) => onChange(sectorId, e.target.value)}>
          <option value="">— None —</option>
          {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
    </div>
  );
}

function IpoEditor({ ipo, data, run, onClose }: { ipo: AdminIpo; data: Overview; run: Run; onClose: () => void }) {
  const [sectorId, setSectorId] = useState(ipo.admin.sectorId ?? ipo.sectorId ?? '');
  const [subSectorId, setSubSectorId] = useState(ipo.admin.sectorId ? (ipo.admin.subSectorId ?? '') : (ipo.subSectorId ?? ''));
  const [board, setBoard] = useState(ipo.board ?? 'Mainboard');
  const [symbol, setSymbol] = useState(ipo.admin.proposedSymbol ?? '');
  const [logo, setLogo] = useState(ipo.admin.logo ?? '');
  const [published, setPublished] = useState(ipo.published);
  const [peers, setPeers] = useState<string[]>(ipo.peers);
  const [peerQ, setPeerQ] = useState('');

  const peerOptions = useMemo(() => {
    const s = peerQ.trim().toLowerCase();
    return data.companies
      .filter((c) => c.dataStatus !== 'not_found')
      .filter((c) => (s ? c.name.toLowerCase().includes(s) || c.ticker.toLowerCase().includes(s) : c.sectorId === sectorId))
      .slice(0, 40);
  }, [data.companies, peerQ, sectorId]);

  const save = () => run(() => api(`/ipos/${ipo.id}`, {
    method: 'PUT',
    body: { sectorId: sectorId || null, subSectorId: subSectorId || null, board, proposedSymbol: symbol.trim() || null, logo: logo.trim() || null, peers, published },
  }), 'IPO updated').then((ok) => ok && onClose());

  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-label={`Edit ${ipo.name}`}>
        <header className="drawer-head">
          <div><h3>{ipo.name}</h3><p className="muted small">{ipo.companyName ?? ''} {ipo.sourceUrl && <a href={ipo.sourceUrl} target="_blank" rel="noreferrer">source ↗</a>}</p></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <div className="drawer-body">
          <section>
            <h4>Classification</h4>
            {ipo.auto && <p className="muted small">Auto-classified from “{ipo.auto.matchedOn}”{ipo.auto.keyword ? ` (keyword “${ipo.auto.keyword}”)` : ''}. Selecting a sector below overrides it; clear it to go back to automatic.</p>}
            {!ipo.auto && ipo.source === 'feed' && <p className="neg small">No automatic match for “{ipo.industry ?? 'no industry label'}”. Assign a sector, or add a keyword to a sector.</p>}
            <SectorPicker data={data} sectorId={sectorId} subSectorId={subSectorId} onChange={(s, ss) => { setSectorId(s); setSubSectorId(ss); }} />
            <div className="grid2">
              <label className="field">Board
                <select className="input" value={board} onChange={(e) => setBoard(e.target.value as 'Mainboard' | 'SME')}><option>Mainboard</option><option>SME</option></select>
              </label>
              <label className="field">Proposed ticker symbol
                <input className="input mono" value={symbol} placeholder={ipo.symbol && !ipo.admin.proposedSymbol ? `${ipo.symbol} (from exchange)` : 'Only if officially announced'} onChange={(e) => setSymbol(e.target.value.toUpperCase())} />
              </label>
            </div>
            <label className="field">Logo URL<input className="input" value={logo} placeholder="https://… (optional)" onChange={(e) => setLogo(e.target.value)} /></label>
            <label className="field check"><input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} /> Published in the app (requires a sector)</label>
          </section>

          <section>
            <h4>Curated peers <span className="muted small">({peers.length} selected)</span></h4>
            <p className="muted small">Curated peers are shown first. Peers named in the RHP and same-sector companies are suggested automatically.</p>
            <input className="input sm" placeholder="Search any listed company…" value={peerQ} onChange={(e) => setPeerQ(e.target.value)} />
            <div className="peer-list">
              {peers.filter((id) => !peerOptions.some((c) => c.id === id)).map((id) => {
                const c = data.companies.find((x) => x.id === id);
                return c ? <label key={id} className="peer on"><input type="checkbox" checked onChange={() => setPeers(peers.filter((x) => x !== id))} />{c.name} <span className="mono muted">{c.ticker}</span></label> : null;
              })}
              {peerOptions.map((c) => (
                <label key={c.id} className={`peer${peers.includes(c.id) ? ' on' : ''}`}>
                  <input type="checkbox" checked={peers.includes(c.id)} onChange={(e) => setPeers(e.target.checked ? [...peers, c.id] : peers.filter((x) => x !== c.id))} />
                  {c.name} <span className="mono muted">{c.ticker}</span>
                </label>
              ))}
              {peerOptions.length === 0 && <p className="muted small">{sectorId ? 'No companies in this sector yet.' : 'Pick a sector, or search.'}</p>}
            </div>
          </section>

          <div className="row-end">
            {ipo.source === 'manual' && (
              <button className="btn danger" onClick={() => confirm(`Delete ${ipo.name}?`) && run(() => api(`/ipos/${ipo.id}`, { method: 'DELETE' }), 'IPO deleted').then((ok) => ok && onClose())}>Delete IPO</button>
            )}
            <span className="spacer" />
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn primary" onClick={save} disabled={published && !sectorId}>Save changes</button>
          </div>

          <section><FinancialsEditor entity="ipo" refId={ipo.id} run={run} /></section>
        </div>
      </aside>
    </div>
  );
}

function CreateIpo({ data, run, onClose }: { data: Overview; run: Run; onClose: () => void }) {
  const [f, setF] = useState({ name: '', companyName: '', board: 'Mainboard', exchange: 'NSE, BSE', status: 'upcoming', issuePrice: '', priceBand: '', issueSizeCr: '', lot: '', openDate: '', closeDate: '', listingDate: '', industry: '', sourceUrl: '' });
  const [sectorId, setSectorId] = useState('');
  const [subSectorId, setSubSectorId] = useState('');
  const [symbol, setSymbol] = useState('');
  const [published, setPublished] = useState(true);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const create = () => run(() => api('/ipos', { method: 'POST', body: { feed: f, sectorId: sectorId || null, subSectorId: subSectorId || null, proposedSymbol: symbol.trim() || null, published } }), 'IPO created').then((ok) => ok && onClose());

  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-label="Add IPO">
        <header className="drawer-head"><h3>Add IPO manually</h3><button className="icon-btn" onClick={onClose} aria-label="Close">✕</button></header>
        <div className="drawer-body">
          <section>
            <div className="grid2">
              <label className="field">IPO name *<input className="input" value={f.name} onChange={set('name')} autoFocus /></label>
              <label className="field">Company legal name<input className="input" value={f.companyName} onChange={set('companyName')} /></label>
              <label className="field">Board *<select className="input" value={f.board} onChange={set('board')}><option>Mainboard</option><option>SME</option></select></label>
              <label className="field">Exchange<select className="input" value={f.exchange} onChange={set('exchange')}><option>NSE, BSE</option><option>NSE</option><option>BSE</option></select></label>
              <label className="field">Status<select className="input" value={f.status} onChange={set('status')}><option value="upcoming">Upcoming</option><option value="open">Open</option><option value="closed">Closed</option><option value="listed">Listed</option></select></label>
              <label className="field">Proposed symbol<input className="input mono" value={symbol} placeholder="Only if officially announced" onChange={(e) => setSymbol(e.target.value.toUpperCase())} /></label>
              <label className="field">Issue price (₹)<input className="input mono" value={f.issuePrice} onChange={set('issuePrice')} /></label>
              <label className="field">Price band<input className="input mono" value={f.priceBand} placeholder="e.g. 95–100" onChange={set('priceBand')} /></label>
              <label className="field">Issue size (₹ Cr)<input className="input mono" value={f.issueSizeCr} onChange={set('issueSizeCr')} /></label>
              <label className="field">Lot size<input className="input mono" value={f.lot} onChange={set('lot')} /></label>
              <label className="field">Opens<input className="input" type="date" value={f.openDate} onChange={set('openDate')} /></label>
              <label className="field">Closes<input className="input" type="date" value={f.closeDate} onChange={set('closeDate')} /></label>
              <label className="field">Listing date<input className="input" type="date" value={f.listingDate} onChange={set('listingDate')} /></label>
              <label className="field">Industry (as in RHP)<input className="input" value={f.industry} onChange={set('industry')} /></label>
            </div>
            <label className="field">Source URL (RHP / DRHP)<input className="input" value={f.sourceUrl} onChange={set('sourceUrl')} /></label>
          </section>
          <section>
            <h4>Classification</h4>
            <SectorPicker data={data} sectorId={sectorId} subSectorId={subSectorId} onChange={(s, ss) => { setSectorId(s); setSubSectorId(ss); }} />
            <label className="field check"><input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} /> Publish in the app</label>
            {published && !sectorId && <p className="neg small">A sector is required to publish.</p>}
          </section>
          <div className="row-end">
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn primary" disabled={!f.name.trim() || (published && !sectorId)} onClick={create}>Create IPO</button>
          </div>
          <p className="muted small">After creating, open the IPO to add its prospectus financials and curated peers.</p>
        </div>
      </aside>
    </div>
  );
}
