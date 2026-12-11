import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useCatalogue } from '../lib/api';
import { fmtPct, fmtSigned, relTime, signClass } from '../lib/format';
import { useWatchlist } from '../lib/store';
import type { IpoSummary } from '../types';
import Icon from './Icon';
import StatusBadge from './StatusBadge';
import Avatar from './Avatar';

export default function AppShell({ children }: { children: ReactNode }) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setNavOpen(false), [loc.pathname, loc.search]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName);
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  return (
    <div className={`shell${navOpen ? ' nav-open' : ''}`}>
      <Sidebar />
      <div className="shell-main">
        <Topbar onSearch={() => setPaletteOpen(true)} onMenu={() => setNavOpen((v) => !v)} />
        <TickerTape />
        {children}
        <footer className="site-foot">
          <span>Tipo · IPO grey-market & listing analytics</span>
          <span>
            GMP: <a href="https://www.investorgain.com/report/live-ipo-gmp/331/" target="_blank" rel="noreferrer">investorgain.com</a> ·
            Prices: Yahoo Finance (delayed) · Grey-market quotes are unofficial. Not investment advice.
          </span>
        </footer>
      </div>
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
      <div className="nav-scrim" onClick={() => setNavOpen(false)} />
    </div>
  );
}

function Sidebar() {
  const cat = useCatalogue();
  const [watch] = useWatchlist();
  const counts = useMemo(() => {
    const c = { open: 0, upcoming: 0, closed: 0, listed: 0, main: 0, sme: 0 };
    for (const i of cat.data?.ipos ?? []) {
      c[i.status]++;
      if (i.status !== 'listed') i.sme ? c.sme++ : c.main++;
    }
    return c;
  }, [cat.data]);

  const item = (to: string, icon: string, label: string, count?: number, end = false) => (
    <NavLink to={to} end={end} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
      <Icon name={icon} />
      <span>{label}</span>
      {count != null && count > 0 && <em>{count}</em>}
    </NavLink>
  );

  return (
    <aside className="sidebar">
      <Link to="/" className="brand">
        <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden>
          <rect width="32" height="32" rx="9" fill="url(#bg)" />
          <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22304f" /><stop offset="1" stopColor="#111a2e" /></linearGradient></defs>
          <path d="M7 21l6-6 4 4 8-9" stroke="#2fb7b2" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="25" cy="10" r="2.6" fill="#e0a52a" />
        </svg>
        <div><b>Tipo</b><small>IPO Analytics</small></div>
      </Link>

      <nav className="nav">
        <div className="nav-label">Markets</div>
        {item('/', 'dashboard', 'Dashboard', undefined, true)}
        {item('/ipos', 'screener', 'Screener', cat.data?.ipos.length, true)}
        {item('/ipos/open', 'open', 'Open now', counts.open)}
        {item('/ipos/upcoming', 'calendar', 'Upcoming', counts.upcoming + counts.closed)}
        {item('/ipos/listed', 'listed', 'Recently listed', counts.listed)}
        <div className="nav-label">Segments</div>
        {item('/ipos/mainboard', 'screener', 'Mainboard', counts.main)}
        {item('/ipos/sme', 'screener', 'SME', counts.sme)}
        {item('/ipos/watchlist', 'star', 'Watchlist', watch.length)}
        <div className="nav-label">Learn</div>
        {item('/methodology', 'book', 'Methodology')}
      </nav>

      <div className="sidebar-foot">
        <div className="feed-status">
          <span className={`pulse${cat.error ? ' err' : cat.data?.stale ? ' warn' : ''}`} />
          <div>
            <b>{cat.error ? 'Feed error' : 'Live feed'}</b>
            <small>{cat.data ? `Source ${relTime(Date.parse(cat.data.fetchedAt))}` : 'Connecting…'}</small>
          </div>
        </div>
      </div>
    </aside>
  );
}

function Topbar({ onSearch, onMenu }: { onSearch: () => void; onMenu: () => void }) {
  const cat = useCatalogue();
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((x) => x + 1), 15_000);
    return () => clearInterval(id);
  }, []);
  const ist = new Date(Date.now() + 19_800_000);
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const weekday = ist.getUTCDay() > 0 && ist.getUTCDay() < 6;
  const market = !weekday ? 'Closed · weekend' : mins < 540 ? 'Pre-market' : mins < 555 ? 'Pre-open' : mins <= 930 ? 'Market open' : 'Closed';
  const isOpen = market === 'Market open';

  return (
    <header className="topbar">
      <button className="icon-btn menu-btn" onClick={onMenu} aria-label="Menu"><Icon name="menu" size={18} /></button>
      <button className="search-trigger" onClick={onSearch}>
        <Icon name="search" />
        <span>Search IPOs, symbols, sectors…</span>
        <kbd>Ctrl K</kbd>
      </button>
      <div className="topbar-right">
        <div className="mkt-clock">
          <span className={`dot${isOpen ? ' on' : ''}`} />
          <span className="mono">{String(ist.getUTCHours()).padStart(2, '0')}:{String(ist.getUTCMinutes()).padStart(2, '0')} IST</span>
          <span className="muted">· NSE {market}</span>
        </div>
        <button className="btn sm ghost" onClick={cat.refresh} title="Refresh data">
          <Icon name="refresh" size={14} /> {cat.receivedAt ? relTime(cat.receivedAt) : '…'}
        </button>
      </div>
    </header>
  );
}

function TickerTape() {
  const cat = useCatalogue();
  const items = useMemo(
    () => (cat.data?.ipos ?? [])
      .filter((i) => i.status !== 'listed' && i.gmp != null)
      .sort((a, b) => (b.gmpPct ?? 0) - (a.gmpPct ?? 0)),
    [cat.data],
  );
  if (!items.length) return <div className="tape tape-empty" />;
  const row = (key: string) => (
    <div className="tape-row" key={key} aria-hidden={key === 'b'}>
      {items.map((i) => (
        <Link to={`/ipo/${i.id}`} key={i.id} className="tape-item" tabIndex={key === 'b' ? -1 : 0}>
          <b>{i.name}</b>
          <span className={`mono ${signClass(i.gmp)}`}>{fmtSigned(i.gmp)}</span>
          <span className={`mono small ${signClass(i.gmpPct)}`}>{fmtPct(i.gmpPct)}</span>
          <em className={`tape-st st-${i.status}`}>{i.status === 'open' ? 'OPEN' : i.status === 'closed' ? 'CLOSED' : 'SOON'}</em>
        </Link>
      ))}
    </div>
  );
  return (
    <div className="tape" style={{ ['--dur' as string]: `${Math.max(30, items.length * 6)}s` }}>
      <div className="tape-label">LIVE GMP</div>
      <div className="tape-track">{row('a')}{row('b')}</div>
    </div>
  );
}

function CommandPalette({ onClose }: { onClose: () => void }) {
  const cat = useCatalogue();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const results: IpoSummary[] = useMemo(() => {
    const all = cat.data?.ipos ?? [];
    const s = q.trim().toLowerCase();
    const rank = (i: IpoSummary) => ({ open: 0, upcoming: 1, closed: 2, listed: 3 })[i.status];
    const list = s
      ? all.filter((i) => i.name.toLowerCase().includes(s) || i.symbol?.toLowerCase().includes(s) || i.board.toLowerCase().includes(s))
      : all.filter((i) => i.status !== 'listed');
    return [...list].sort((a, b) => rank(a) - rank(b)).slice(0, 9);
  }, [q, cat.data]);

  const go = (id: number) => {
    nav(`/ipo/${id}`);
    onClose();
  };

  return (
    <div className="palette-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-label="Search IPOs">
        <div className="palette-input">
          <Icon name="search" size={18} />
          <input
            ref={input}
            value={q}
            placeholder="Search by company, NSE symbol or board…"
            onChange={(e) => { setQ(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              if (e.key === 'Enter' && results[active]) go(results[active].id);
              if (e.key === 'Escape') onClose();
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-list" role="listbox">
          {!q && <div className="palette-hint">Active IPOs</div>}
          {results.length === 0 && <div className="palette-empty">No IPO matches “{q}”.</div>}
          {results.map((r, i) => (
            <button key={r.id} role="option" aria-selected={i === active} className={i === active ? 'active' : ''} onMouseEnter={() => setActive(i)} onClick={() => go(r.id)}>
              <Avatar name={r.name} size={30} />
              <span className="pl-name">{r.name}<small>{r.symbol ?? r.board} · {r.board}</small></span>
              <span className={`mono small ${signClass(r.gmp)}`}>{r.gmp != null ? `${fmtSigned(r.gmp)} (${fmtPct(r.gmpPct)})` : ''}</span>
              <StatusBadge status={r.status} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
