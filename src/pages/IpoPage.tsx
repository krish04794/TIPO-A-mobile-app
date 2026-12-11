import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { IpoDetail, Level } from '../types';
import { usePoll } from '../lib/api';
import { daysBetween, fmtCr, fmtDate, fmtDateTime, fmtNum, fmtPct, fmtPrice, fmtSigned, fmtX, relDay, relTime, signClass, todayIST } from '../lib/format';
import StatusBadge from '../components/StatusBadge';
import GmpPanel from '../components/GmpPanel';
import PricePanel from '../components/PricePanel';
import Avatar from '../components/Avatar';
import WatchStar from '../components/WatchStar';
import Icon from '../components/Icon';

export default function IpoPage() {
  const { id } = useParams();
  const q = usePoll<IpoDetail>(`/api/ipos/${id}`, 120_000);

  if (q.loading && !q.data) {
    return (
      <main className="page">
        <div className="sk sk-title" />
        <div className="facts sk-block" style={{ height: 90 }} />
        <div className="dual"><div className="card sk-block" style={{ height: 560 }} /><div className="card sk-block" style={{ height: 560 }} /></div>
      </main>
    );
  }
  if (!q.data) {
    return (
      <main className="page">
        <div className="card empty-state">
          <h2>Couldn't load this IPO</h2>
          <p className="muted">{q.error}</p>
          <div className="row-gap"><button className="btn" onClick={q.refresh}>Retry</button><Link className="btn primary" to="/">Back to dashboard</Link></div>
        </div>
      </main>
    );
  }
  return <IpoView key={q.data.id} ipo={q.data} receivedAt={q.receivedAt} />;
}

function IpoView({ ipo, receivedAt }: { ipo: IpoDetail; receivedAt: number | null }) {
  const [gmpLevels, setGmpLevels] = useState<Level[]>([]);
  const [priceLevels, setPriceLevels] = useState<Level[]>([]);
  const [quote, setQuote] = useState<{ price: number | null }>({ price: null });

  const issue = ipo.issuePrice ?? ipo.priceHigh ?? 0;
  const lastTick = ipo.ticks[ipo.ticks.length - 1];
  const firstTick = ipo.ticks[0];
  const gmp = ipo.gmp ?? lastTick?.gmp ?? null;
  const gmpPct = gmp != null && issue ? (gmp / issue) * 100 : null;
  const expected = gmp != null ? issue + gmp : null;
  const listed = ipo.status === 'listed';
  const gain = ipo.listingGainPct ?? (ipo.listingPrice && issue ? ((ipo.listingPrice - issue) / issue) * 100 : null);
  const latest = quote.price ?? ipo.ltp ?? null;
  const sinceIssue = latest && issue ? ((latest - issue) / issue) * 100 : null;
  const minInvest = issue && ipo.lot ? issue * ipo.lot : null;
  const gmpChange = firstTick && gmp != null ? gmp - firstTick.gmp : null;

  const confluence = useMemo(() => {
    if (!gmpLevels.length || !priceLevels.length) return [];
    return gmpLevels
      .map((g) => {
        const p = priceLevels.reduce((best, x) => (Math.abs(x.price - g.price) < Math.abs(best.price - g.price) ? x : best));
        return { g, p, diff: ((p.price - g.price) / g.price) * 100 };
      })
      .sort((a, b) => b.g.price - a.g.price);
  }, [gmpLevels, priceLevels]);

  const today = todayIST();
  const steps: [string, string | null | undefined][] = [
    ['Anchor', ipo.anchorDate], ['Opens', ipo.openDate], ['Closes', ipo.closeDate], ['Allotment', ipo.allotmentDate],
    ['Refunds', ipo.refundDate], ['Demat credit', ipo.creditDate], ['Listing', ipo.listingDate],
  ];
  const shownSteps = steps.filter(([, d]) => d);
  const nextIdx = shownSteps.findIndex(([, d]) => d! > today);

  return (
    <main className="page">
      <nav className="crumbs">
        <Link to="/">Dashboard</Link><span>/</span>
        <Link to={listed ? '/ipos/listed' : '/ipos'}>{listed ? 'Recently listed' : 'Screener'}</Link><span>/</span>
        <span>{ipo.name}</span>
      </nav>

      <section className="hero-card card">
        <div className="hero-left">
          <Avatar name={ipo.name} size={60} />
          <div>
            <div className="hero-title">
              <h1>{ipo.name}</h1>
              <WatchStar id={ipo.id} />
            </div>
            <div className="chips">
              <StatusBadge status={ipo.status} />
              <span className="chip">{ipo.board}</span>
              {ipo.sector && <span className="chip">{ipo.sector}</span>}
              {ipo.symbol && <span className="chip mono">{ipo.symbol}</span>}
              {ipo.listingAt && <span className="chip">{ipo.listingAt}</span>}
              {ipo.website && <a className="chip link-chip" href={ipo.website} target="_blank" rel="noreferrer">Website <Icon name="external" size={11} /></a>}
            </div>
          </div>
        </div>
        <div className="hero-right">
          <div className="hero-gmp">
            <span className="hg-label">{listed ? 'Final GMP' : 'Live GMP'}</span>
            <span className={`hg-val mono ${signClass(gmp)}`}>{gmp != null ? fmtSigned(gmp) : '—'}</span>
            <span className={`hg-pct mono ${signClass(gmpPct)}`}>{fmtPct(gmpPct)}{gmpChange != null && gmpChange !== 0 ? ` · ${fmtSigned(gmpChange)} since first quote` : ''}</span>
          </div>
          <div className="hero-est">
            <div><span>{listed ? 'GMP-implied' : 'Est. listing'}</span><b className="mono">{fmtPrice(expected)}</b></div>
            <div><span>Est. P&amp;L / lot</span><b className={`mono ${signClass(gmp)}`}>{gmp != null && ipo.lot ? fmtSigned(gmp * ipo.lot) : '—'}</b></div>
          </div>
          <div className="hero-meta">
            {lastTick ? <>Last quote {fmtDateTime(lastTick.t)} IST</> : 'No quotes yet'} · synced {relTime(receivedAt)}
            {' · '}<a href={ipo.sourceUrl} target="_blank" rel="noreferrer">source <Icon name="external" size={11} /></a>
          </div>
        </div>
      </section>

      <section className="facts">
        <Fact label="Price band" value={ipo.priceBand ? `₹${ipo.priceBand}` : fmtPrice(issue)} />
        <Fact label="Lot · min. invest" value={`${fmtNum(ipo.lot)} · ${fmtPrice(minInvest)}`} />
        <Fact label="Issue size" value={fmtCr(ipo.sizeCr)} />
        <Fact label="Subscribed" value={fmtX(ipo.subscription)} tone={ipo.subscription != null && ipo.subscription >= 1 ? 'pos' : ''} />
        <Fact label="P/E · Mkt cap" value={`${ipo.peRatio != null ? ipo.peRatio.toFixed(1) : '—'} · ${fmtCr(ipo.marketCapCr)}`} />
        <Fact label="Promoters pre → post" value={ipo.promoterPre != null ? `${ipo.promoterPre}% → ${ipo.promoterPost ?? '—'}%` : '—'} />
      </section>

      <ol className="stepper">
        {shownSteps.map(([label, d], i) => (
          <li key={label} className={`${d! <= today ? 'done' : ''}${i === nextIdx ? ' next' : ''}`}>
            <span className="st-dot" />
            <span className="st-label">{label}</span>
            <span className="st-date mono">{fmtDate(d, false)}</span>
            {i === nextIdx && <span className="st-in">{relDay(d)}</span>}
          </li>
        ))}
      </ol>

      {listed && (
        <section className="outcome">
          <Fact label="Listing price" value={fmtPrice(ipo.listingPrice)} sub={fmtPct(gain)} tone={signClass(gain)} />
          <Fact label="GMP miss" value={gain != null && gmpPct != null ? `${(gain - gmpPct) > 0 ? '+' : ''}${(gain - gmpPct).toFixed(1)} pts` : '—'}
            sub={gain != null && gmpPct != null ? (Math.abs(gain - gmpPct) < 3 ? 'GMP was on target' : gain > gmpPct ? 'listed above GMP' : 'listed below GMP') : ''}
            tone={gain != null && gmpPct != null ? signClass(gain - gmpPct) : ''} />
          <Fact label="Listing-day close" value={fmtPrice(ipo.listingDayClose)} sub={ipo.listingDayClose && issue ? fmtPct(((ipo.listingDayClose - issue) / issue) * 100) : ''} tone={signClass(ipo.listingDayClose && issue ? ipo.listingDayClose - issue : null)} />
          <Fact label="Latest price" value={fmtPrice(latest)} sub={sinceIssue != null ? `${fmtPct(sinceIssue)} vs issue` : ''} tone={signClass(sinceIssue)} />
          <Fact label="Days since listing" value={ipo.listingDate ? String(daysBetween(ipo.listingDate, today)) : '—'} />
        </section>
      )}

      <div className="dual">
        <GmpPanel ipo={ipo} listingOpen={ipo.listingPrice} onLevels={setGmpLevels} />
        <PricePanel ipo={ipo} expectedListing={expected} onLevels={setPriceLevels} onQuote={setQuote} />
      </div>

      <section className="split">
        <div className="card">
          <header className="card-head">
            <div><div className="eyebrow">Cross-market comparison</div><h2 className="card-title">Level confluence</h2></div>
          </header>
          <p className="muted small pad-x">
            Each GMP level is converted to an implied share price (issue + GMP) and matched to the nearest post-listing level.
            A gap under 3% means the grey market and the exchange respected the same zone.
          </p>
          {confluence.length === 0 ? (
            <div className="empty-row big">{!listed ? `Available after listing${ipo.listingDate ? ` on ${fmtDate(ipo.listingDate)}` : ''}.` : 'Add or auto-detect levels on both charts to compare.'}</div>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>GMP level</th><th className="r">Implied</th><th>Nearest price level</th><th className="r">Price</th><th className="r">Gap</th><th>Read</th></tr></thead>
                <tbody>
                  {confluence.map(({ g, p, diff }) => {
                    const near = Math.abs(diff) < 3;
                    return (
                      <tr key={g.id} className={near ? 'hl' : ''}>
                        <td><span className={`kind-tag ${g.kind}`}>{g.kind === 'support' ? 'S' : 'R'}</span> {fmtSigned(g.price - issue)} <small className="muted">{g.source === 'manual' ? g.label || 'manual' : `×${g.touches}`}</small></td>
                        <td className="r mono">{fmtPrice(g.price)}</td>
                        <td><span className={`kind-tag ${p.kind}`}>{p.kind === 'support' ? 'S' : 'R'}</span> <small className="muted">{p.source === 'manual' ? p.label || 'manual' : `auto ×${p.touches}`}</small></td>
                        <td className="r mono">{fmtPrice(p.price)}</td>
                        <td className="r mono">{fmtPct(diff)}</td>
                        <td>{near ? <span className="badge ok"><i />Confluent</span> : <span className="muted small">{Math.abs(diff) < 10 ? 'Nearby' : 'Divergent'}</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <header className="card-head">
            <div><div className="eyebrow">Grey market</div><h2 className="card-title">Quote log</h2></div>
            <span className="muted small">{ipo.ticks.length} quotes</span>
          </header>
          {ipo.ticks.length === 0 ? (
            <div className="empty-row big">No grey-market quotes yet.</div>
          ) : (
            <div className="table-scroll quote-log">
              <table className="data-table compact">
                <thead><tr><th>Time (IST)</th><th className="r">GMP</th><th className="r">Δ</th><th className="r">Implied</th></tr></thead>
                <tbody>
                  {[...ipo.ticks].reverse().slice(0, 60).map((t, i, arr) => {
                    const prev = arr[i + 1];
                    const d = prev ? t.gmp - prev.gmp : null;
                    return (
                      <tr key={t.t}>
                        <td className="mono small">{fmtDateTime(t.t)}</td>
                        <td className={`r mono ${signClass(t.gmp)}`}>{fmtSigned(t.gmp)}</td>
                        <td className={`r mono small ${signClass(d)}`}>{d ? (d > 0 ? '▲ ' : '▼ ') + Math.abs(d) : '·'}</td>
                        <td className="r mono">{fmtPrice(issue + t.gmp)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function Fact({ label, value, sub, tone = '' }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="fact">
      <div className="fact-label">{label}</div>
      <div className={`fact-value mono ${tone}`}>{value}</div>
      {sub ? <div className={`fact-sub mono ${tone}`}>{sub}</div> : null}
    </div>
  );
}
