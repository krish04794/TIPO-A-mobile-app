import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useCatalogue } from '../lib/api';
import { useWatchlist } from '../lib/store';
import { fmtCr, fmtDate, fmtPct, fmtPrice, fmtSigned, signClass } from '../lib/format';
import type { IpoSummary, Status } from '../types';
import Avatar from '../components/Avatar';
import StatusBadge from '../components/StatusBadge';
import Sparkline from '../components/Sparkline';
import SubBar from '../components/SubBar';
import WatchStar from '../components/WatchStar';
import Segmented from '../components/Segmented';

type Seg = 'all' | 'open' | 'upcoming' | 'listed' | 'mainboard' | 'sme' | 'watchlist';
type SortKey = 'name' | 'listingDate' | 'sizeCr' | 'gmpPct' | 'subscription' | 'listingGainPct' | 'issuePrice';

const TITLES: Record<Seg, [string, string]> = {
  all: ['IPO screener', 'Every open, upcoming and recently listed issue tracked by the live feed.'],
  open: ['Open for bidding', 'Issues accepting applications right now.'],
  upcoming: ['Upcoming & in allotment', 'Announced issues and closed issues awaiting listing.'],
  listed: ['Recently listed', 'How each issue listed against its final grey-market premium.'],
  mainboard: ['Mainboard IPOs', 'Active mainboard issues on NSE and BSE.'],
  sme: ['SME IPOs', 'Active NSE Emerge and BSE SME issues.'],
  watchlist: ['Watchlist', 'IPOs you have starred. Saved in this browser.'],
};

export default function Screener() {
  const { segment = 'all' } = useParams();
  const seg = (segment in TITLES ? segment : 'all') as Seg;
  const cat = useCatalogue();
  const nav = useNavigate();
  const [watch] = useWatchlist();
  const [q, setQ] = useState('');
  const [board, setBoard] = useState<'all' | 'main' | 'sme'>('all');
  const [status, setStatus] = useState<'all' | Status>('all');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'listingDate', dir: seg === 'upcoming' || seg === 'open' ? 1 : -1 });

  const base = useMemo(() => {
    const all = cat.data?.ipos ?? [];
    switch (seg) {
      case 'open': return all.filter((i) => i.status === 'open');
      case 'upcoming': return all.filter((i) => i.status === 'upcoming' || i.status === 'closed');
      case 'listed': return all.filter((i) => i.status === 'listed');
      case 'mainboard': return all.filter((i) => !i.sme && i.status !== 'listed');
      case 'sme': return all.filter((i) => i.sme && i.status !== 'listed');
      case 'watchlist': return all.filter((i) => watch.includes(i.id));
      default: return all;
    }
  }, [cat.data, seg, watch]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const val = (r: IpoSummary): string | number => {
      const v = r[sort.key];
      return typeof v === 'string' ? v : v ?? (sort.dir === 1 ? Infinity : -Infinity);
    };
    return base
      .filter((r) => board === 'all' || (board === 'sme') === r.sme)
      .filter((r) => status === 'all' || r.status === status)
      .filter((r) => !s || r.name.toLowerCase().includes(s) || r.symbol?.toLowerCase().includes(s))
      .sort((a, b) => {
        const x = val(a);
        const y = val(b);
        return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
      });
  }, [base, q, board, status, sort]);

  const statusCounts = useMemo(() => {
    const c: Record<string, number> = { all: base.length };
    base.forEach((i) => (c[i.status] = (c[i.status] ?? 0) + 1));
    return c;
  }, [base]);

  const th = (key: SortKey, label: string, right = false) => (
    <th
      className={`sortable${right ? ' r' : ''}${sort.key === key ? ' sorted' : ''}`}
      onClick={() => setSort({ key, dir: sort.key === key ? (-sort.dir as 1 | -1) : key === 'name' || key === 'listingDate' ? 1 : -1 })}
      aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
    >
      {label}<span className="sort-ind">{sort.key === key ? (sort.dir === 1 ? '▲' : '▼') : ''}</span>
    </th>
  );

  const [title, desc] = TITLES[seg];
  const showListed = seg === 'listed' || rows.some((r) => r.status === 'listed');

  return (
    <main className="page">
      <section className="page-head">
        <div>
          <div className="eyebrow">Screener</div>
          <h1>{title}</h1>
          <p className="lede">{desc}</p>
        </div>
      </section>

      <div className="card">
        <div className="table-toolbar">
          <div className="toolbar-group">
            {seg === 'all' && (
              <Segmented
                value={status}
                onChange={setStatus}
                label="Status"
                options={[['all', `All ${statusCounts.all ?? 0}`], ['open', `Open ${statusCounts.open ?? 0}`], ['upcoming', `Upcoming ${statusCounts.upcoming ?? 0}`], ['closed', `Closed ${statusCounts.closed ?? 0}`], ['listed', `Listed ${statusCounts.listed ?? 0}`]]}
              />
            )}
            {seg !== 'mainboard' && seg !== 'sme' && (
              <Segmented value={board} onChange={setBoard} label="Board" options={[['all', 'All boards'], ['main', 'Mainboard'], ['sme', 'SME']]} />
            )}
          </div>
          <input className="input sm" placeholder="Filter by name or symbol…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter table" />
        </div>

        <div className="table-scroll">
          <table className="data-table screener">
            <thead>
              <tr>
                <th style={{ width: 34 }} />
                {th('name', 'Company')}
                <th>Status</th>
                {th('issuePrice', 'Price', true)}
                {th('gmpPct', 'GMP', true)}
                <th>Trend</th>
                {th('subscription', 'Subscribed')}
                {th('sizeCr', 'Size', true)}
                <th>Bidding</th>
                {th('listingDate', 'Listing')}
                {showListed && th('listingGainPct', 'Listing gain', true)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="clickable" tabIndex={0} onClick={() => nav(`/ipo/${r.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/ipo/${r.id}`)}>
                  <td><WatchStar id={r.id} /></td>
                  <td>
                    <div className="co">
                      <Avatar name={r.name} size={30} />
                      <span><b className="co-name">{r.name}</b><span className="co-meta">{r.symbol ?? '—'} · {r.board}</span></span>
                    </div>
                  </td>
                  <td><StatusBadge status={r.status} /></td>
                  <td className="r mono">{fmtPrice(r.issuePrice)}</td>
                  <td className="r mono">
                    <div className={signClass(r.gmp)}>{r.gmp != null ? fmtSigned(r.gmp) : '—'}</div>
                    <div className={`small ${signClass(r.gmpPct)}`}>{r.gmp != null ? fmtPct(r.gmpPct) : ''}</div>
                  </td>
                  <td>{r.spark && r.spark.length > 1 ? <Sparkline values={r.spark} /> : <span className="muted small">{r.gmpLow != null && r.gmpHigh != null && r.gmpHigh > 0 ? `${r.gmpLow}–${r.gmpHigh}` : '—'}</span>}</td>
                  <td><SubBar value={r.subscription} /></td>
                  <td className="r mono nowrap">{fmtCr(r.sizeCr)}</td>
                  <td className="mono small nowrap">{r.openDate ? `${fmtDate(r.openDate, false)} – ${fmtDate(r.closeDate, false)}` : '—'}</td>
                  <td className="mono small nowrap">{fmtDate(r.listingDate)}</td>
                  {showListed && <td className={`r mono ${signClass(r.listingGainPct)}`}>{r.status === 'listed' ? fmtPct(r.listingGainPct) : ''}</td>}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={11} className="empty-row big">
                  {seg === 'watchlist' ? 'Your watchlist is empty — star any IPO to pin it here.' : cat.loading ? 'Loading live feed…' : 'No IPOs match these filters.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="table-note">
          GMP is the unofficial grey-market premium over the upper price band, from investorgain.com, refreshed every 10 minutes.
          Listing gain = listing-day open vs issue price.
        </p>
      </div>
    </main>
  );
}
