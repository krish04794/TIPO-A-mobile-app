import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCatalogue } from '../lib/api';
import { addDays, fmtDate, fmtDay, fmtPct, fmtPrice, fmtSigned, relDay, signClass, todayIST } from '../lib/format';
import type { IpoSummary } from '../types';
import IpoCard from '../components/IpoCard';
import AccuracyScatter from '../components/AccuracyScatter';
import Avatar from '../components/Avatar';
import StatusBadge from '../components/StatusBadge';
import Icon from '../components/Icon';

export default function Dashboard() {
  const cat = useCatalogue();
  const nav = useNavigate();
  const ipos = cat.data?.ipos ?? [];
  const today = todayIST();

  const open = useMemo(() => ipos.filter((i) => i.status === 'open').sort(byMainboardThenGmp), [ipos]);
  const upcoming = useMemo(
    () => ipos.filter((i) => i.status === 'upcoming' || i.status === 'closed').sort((a, b) => (a.listingDate ?? '').localeCompare(b.listingDate ?? '')),
    [ipos],
  );
  const listed = useMemo(
    () => ipos.filter((i) => i.status === 'listed').sort((a, b) => (b.listingDate ?? '').localeCompare(a.listingDate ?? '')),
    [ipos],
  );

  const kpi = useMemo(() => {
    const active = ipos.filter((i) => i.status !== 'listed');
    const mainGmp = active.filter((i) => !i.sme && i.gmpPct != null);
    const recent = listed.filter((i) => i.gmpPct != null && i.listingGainPct != null).slice(0, 40);
    const dir = (v: number) => (v > 2 ? 1 : v < -2 ? -1 : 0);
    return {
      open: open.length,
      upcoming: upcoming.length,
      listingWeek: active.filter((i) => i.listingDate && i.listingDate >= today && i.listingDate <= addDays(today, 7)).length,
      avgGmp: mainGmp.length ? mainGmp.reduce((s, i) => s + i.gmpPct!, 0) / mainGmp.length : null,
      hit: recent.length ? (recent.filter((i) => dir(i.gmpPct!) === dir(i.listingGainPct!)).length / recent.length) * 100 : null,
      mae: recent.length ? recent.reduce((s, i) => s + Math.abs(i.listingGainPct! - i.gmpPct!), 0) / recent.length : null,
      avgGain: recent.length ? recent.reduce((s, i) => s + i.listingGainPct!, 0) / recent.length : null,
      n: recent.length,
    };
  }, [ipos, open, upcoming, listed, today]);

  const calendar = useMemo(() => {
    const groups = new Map<string, IpoSummary[]>();
    for (const i of upcoming) {
      const key = i.listingDate ?? 'TBA';
      groups.set(key, [...(groups.get(key) ?? []), i]);
    }
    return [...groups.entries()];
  }, [upcoming]);

  if (cat.loading && !cat.data) return <main className="page"><DashboardSkeleton /></main>;
  if (cat.error && !cat.data) {
    return (
      <main className="page">
        <div className="card empty-state">
          <h2>Live feed unavailable</h2>
          <p className="muted">{cat.error}. Make sure the API server is running (<code>npm run dev</code> starts both).</p>
          <button className="btn primary" onClick={cat.refresh}>Retry</button>
        </div>
      </main>
    );
  }

  return (
    <main className="page">
      <section className="page-head">
        <div>
          <div className="eyebrow">{fmtDay(today)}, {fmtDate(today)} · India</div>
          <h1>IPO market overview</h1>
          <p className="lede">Live grey-market premiums for every open and upcoming issue, with how past GMPs held up on listing day.</p>
        </div>
      </section>

      <section className="kpi-strip">
        <Kpi label="Open for bidding" value={kpi.open} sub={`${open.filter((i) => !i.sme).length} mainboard · ${open.filter((i) => i.sme).length} SME`} />
        <Kpi label="Upcoming & in allotment" value={kpi.upcoming} sub={`${kpi.listingWeek} list in the next 7 days`} />
        <Kpi label="Avg mainboard GMP" value={fmtPct(kpi.avgGmp)} tone={signClass(kpi.avgGmp)} sub="active issues, vs upper band" />
        <Kpi label="Avg listing gain" value={fmtPct(kpi.avgGain)} tone={signClass(kpi.avgGain)} sub={`last ${kpi.n} listings`} />
        <Kpi label="GMP direction hit-rate" value={kpi.hit != null ? `${kpi.hit.toFixed(0)}%` : '—'} sub="gain / flat / loss called right" />
        <Kpi label="Mean GMP error" value={kpi.mae != null ? `${kpi.mae.toFixed(1)} pts` : '—'} sub="|listing gain − GMP %|" />
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Open for bidding <span className="count">{open.length}</span></h2>
          <Link to="/ipos/open" className="link">View in screener <Icon name="arrow" size={14} /></Link>
        </div>
        {open.length === 0 ? (
          <div className="card empty-state small-pad"><p className="muted">No issue is open for bidding right now. Upcoming issues are listed below.</p></div>
        ) : (
          <div className="card-grid">{open.map((i) => <IpoCard key={i.id} ipo={i} />)}</div>
        )}
      </section>

      <section className="split">
        <div className="card">
          <header className="card-head">
            <div><div className="eyebrow">Next up</div><h2 className="card-title">Listing calendar</h2></div>
            <Link to="/ipos/upcoming" className="link">All upcoming <Icon name="arrow" size={14} /></Link>
          </header>
          <div className="calendar">
            {calendar.length === 0 && <p className="muted pad">Nothing scheduled.</p>}
            {calendar.map(([date, list]) => (
              <div className="cal-group" key={date}>
                <div className="cal-date">
                  {date === 'TBA' ? <b>TBA</b> : <><span>{fmtDay(date)}</span><b>{+date.slice(8, 10)}</b><span>{fmtDate(date, false).split(' ')[1]}</span></>}
                </div>
                <div className="cal-items">
                  <div className="cal-rel">{date === 'TBA' ? 'Listing date to be announced' : `Lists ${relDay(date)}`}</div>
                  {list.map((i) => (
                    <button key={i.id} className="cal-item" onClick={() => nav(`/ipo/${i.id}`)}>
                      <Avatar name={i.name} size={26} />
                      <span className="ci-name">{i.name}<small>{i.board} · {fmtPrice(i.issuePrice)}</small></span>
                      <StatusBadge status={i.status} />
                      <span className={`mono ci-gmp ${signClass(i.gmp)}`}>{i.gmp != null ? fmtSigned(i.gmp) : '—'}<small>{i.gmp != null ? fmtPct(i.gmpPct) : 'no GMP'}</small></span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <header className="card-head">
            <div><div className="eyebrow">Track record · last {listed.filter((i) => i.gmpPct != null && i.listingGainPct != null).length} listings</div><h2 className="card-title">Did the GMP call it?</h2></div>
          </header>
          <div className="pad"><AccuracyScatter ipos={listed} /></div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Recently listed</h2>
          <Link to="/ipos/listed" className="link">All {listed.length} listings <Icon name="arrow" size={14} /></Link>
        </div>
        <div className="card table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Company</th><th>Listed</th><th className="r">Issue</th><th className="r">Final GMP</th>
                <th className="r">Listing price</th><th className="r">Listing gain</th><th className="r">GMP miss</th><th className="r">Latest</th>
              </tr>
            </thead>
            <tbody>
              {listed.slice(0, 12).map((i) => {
                const miss = i.listingGainPct != null && i.gmpPct != null ? i.listingGainPct - i.gmpPct : null;
                const ret = i.ltp && i.issuePrice ? ((i.ltp - i.issuePrice) / i.issuePrice) * 100 : null;
                return (
                  <tr key={i.id} className="clickable" onClick={() => nav(`/ipo/${i.id}`)}>
                    <td><div className="co"><Avatar name={i.name} size={28} /><span><b className="co-name">{i.name}</b><span className="co-meta">{i.symbol ?? '—'} · {i.board}</span></span></div></td>
                    <td className="mono small">{fmtDate(i.listingDate)}</td>
                    <td className="r mono">{fmtPrice(i.issuePrice)}</td>
                    <td className="r mono"><span className={signClass(i.gmp)}>{fmtSigned(i.gmp)}</span> <small className="muted">{fmtPct(i.gmpPct)}</small></td>
                    <td className="r mono">{fmtPrice(i.listingPrice)}</td>
                    <td className={`r mono ${signClass(i.listingGainPct)}`}>{fmtPct(i.listingGainPct)}</td>
                    <td className={`r mono ${signClass(miss)}`}>{miss != null ? `${miss > 0 ? '+' : ''}${miss.toFixed(1)}` : '—'}</td>
                    <td className="r mono">{fmtPrice(i.ltp)} <small className={signClass(ret)}>{fmtPct(ret)}</small></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function byMainboardThenGmp(a: IpoSummary, b: IpoSummary) {
  return Number(a.sme) - Number(b.sme) || (b.gmpPct ?? -1e9) - (a.gmpPct ?? -1e9);
}

function Kpi({ label, value, sub, tone = '' }: { label: string; value: string | number; sub: string; tone?: string }) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className={`kpi-value mono ${tone}`}>{value}</div>
      <div className="kpi-sub">{sub}</div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <div className="sk sk-title" />
      <div className="kpi-strip">{Array.from({ length: 6 }, (_, i) => <div key={i} className="kpi sk-block" />)}</div>
      <div className="card-grid">{Array.from({ length: 4 }, (_, i) => <div key={i} className="ipo-card sk-block" style={{ height: 250 }} />)}</div>
    </>
  );
}
