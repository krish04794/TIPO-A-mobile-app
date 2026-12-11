import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getToken, setToken, type Overview } from './api';
import IposTab from './IposTab';
import SectorsTab from './SectorsTab';
import CompaniesTab from './CompaniesTab';
import './admin.css';

type Tab = 'ipos' | 'sectors' | 'companies';

export default function AdminApp() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('ipos');
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await api<Overview>('/overview'));
      setError('');
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 401) setAuthed(false);
      else setError(err.message);
    }
  }, []);

  useEffect(() => {
    if (!getToken()) { setAuthed(false); return; }
    api('/session').then(() => { setAuthed(true); load(); }).catch(() => setAuthed(false));
  }, [load]);

  const notify = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(''), 2600);
  };
  /** Run a mutation, reload the overview, and show feedback. */
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      await load();
      notify(ok);
      return true;
    } catch (e) {
      notify(`⚠ ${(e as Error).message}`);
      return false;
    }
  };

  if (authed === null) return <div className="adm-center"><p className="muted">Checking session…</p></div>;
  if (!authed) return <Login onOk={() => { setAuthed(true); load(); }} />;

  const needs = data?.ipos.filter((i) => !i.sectorId && i.status !== 'listed').length ?? 0;
  const unverified = data?.companies.filter((c) => c.dataStatus === 'not_found').length ?? 0;

  return (
    <div className="adm">
      <header className="adm-top">
        <div className="adm-brand">
          <Link to="/">Tipo</Link><span>Admin · Sector management</span>
        </div>
        <nav className="adm-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'ipos'} className={tab === 'ipos' ? 'on' : ''} onClick={() => setTab('ipos')}>
            IPOs {needs > 0 && <em className="warn">{needs} need sector</em>}
          </button>
          <button role="tab" aria-selected={tab === 'sectors'} className={tab === 'sectors' ? 'on' : ''} onClick={() => setTab('sectors')}>Sectors <em>{data?.sectors.length ?? ''}</em></button>
          <button role="tab" aria-selected={tab === 'companies'} className={tab === 'companies' ? 'on' : ''} onClick={() => setTab('companies')}>
            Listed companies <em>{data?.companies.length ?? ''}</em>{unverified > 0 && <em className="warn">{unverified} unverified</em>}
          </button>
        </nav>
        <button className="btn sm ghost" onClick={() => { setToken(''); setAuthed(false); }}>Sign out</button>
      </header>
      <main className="adm-main">
        {error && <div className="adm-error">{error}</div>}
        {!data ? <p className="muted">Loading…</p> : (
          <>
            {tab === 'ipos' && <IposTab data={data} run={run} />}
            {tab === 'sectors' && <SectorsTab data={data} run={run} />}
            {tab === 'companies' && <CompaniesTab data={data} run={run} />}
          </>
        )}
      </main>
      {toast && <div className="adm-toast" role="status">{toast}</div>}
    </div>
  );
}

function Login({ onOk }: { onOk: () => void }) {
  const [t, setT] = useState('');
  const [err, setErr] = useState('');
  return (
    <div className="adm-center">
      <form
        className="card adm-login"
        onSubmit={async (e) => {
          e.preventDefault();
          setToken(t.trim());
          try { await api('/session'); onOk(); } catch (er) { setErr((er as Error).message); setToken(''); }
        }}
      >
        <h1>Tipo admin</h1>
        <p className="muted small">Enter the admin token. The API server prints it at startup and saves it in <code>server/.data/admin-token.txt</code>, or set your own with the <code>ADMIN_TOKEN</code> environment variable.</p>
        <input className="input" type="password" value={t} onChange={(e) => setT(e.target.value)} placeholder="Admin token" autoFocus aria-label="Admin token" />
        {err && <p className="neg small">{err}</p>}
        <button className="btn primary" disabled={!t.trim()}>Sign in</button>
      </form>
    </div>
  );
}

export type Run = (fn: () => Promise<unknown>, ok: string) => Promise<boolean>;
