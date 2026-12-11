import { Link } from 'react-router-dom';
import type { IpoSummary } from '../types';
import { fmtCr, fmtDate, fmtPct, fmtPrice, fmtSigned, relDay, signClass } from '../lib/format';
import Avatar from './Avatar';
import Sparkline from './Sparkline';
import SubBar from './SubBar';
import StatusBadge from './StatusBadge';
import WatchStar from './WatchStar';

export default function IpoCard({ ipo }: { ipo: IpoSummary }) {
  const minInvest = ipo.issuePrice && ipo.lot ? ipo.issuePrice * ipo.lot : null;
  const lo = ipo.gmpLow ?? null;
  const hi = ipo.gmpHigh ?? null;
  const pos = ipo.gmp != null && lo != null && hi != null && hi > lo ? ((ipo.gmp - lo) / (hi - lo)) * 100 : null;
  const when = ipo.status === 'open' ? `Closes ${relDay(ipo.closeDate)}` : ipo.status === 'upcoming' ? `Opens ${relDay(ipo.openDate)}` : `Lists ${relDay(ipo.listingDate)}`;

  return (
    <Link to={`/ipo/${ipo.id}`} className="ipo-card">
      <div className="ic-head">
        <Avatar name={ipo.name} size={38} />
        <div className="ic-title">
          <b>{ipo.name}</b>
          <span>{ipo.board}{ipo.symbol ? ` · ${ipo.symbol}` : ''}</span>
        </div>
        <WatchStar id={ipo.id} />
      </div>

      <div className="ic-gmp">
        <div>
          <div className="ic-label">GMP</div>
          <div className={`ic-gmp-val mono ${signClass(ipo.gmp)}`}>{ipo.gmp != null ? fmtSigned(ipo.gmp) : 'No quote'}</div>
          <div className={`mono small ${signClass(ipo.gmpPct)}`}>{ipo.gmp != null ? `${fmtPct(ipo.gmpPct)} · est. ${fmtPrice((ipo.issuePrice ?? 0) + ipo.gmp)}` : 'awaiting grey market'}</div>
        </div>
        {ipo.spark && ipo.spark.length > 1 && <Sparkline values={ipo.spark} width={104} height={40} />}
      </div>

      {pos != null && (
        <div className="ic-range" title="Lowest / highest GMP seen">
          <span className="mono">{fmtSigned(lo)}</span>
          <div className="range-track"><i style={{ left: `${pos}%` }} /></div>
          <span className="mono">{fmtSigned(hi)}</span>
        </div>
      )}

      <dl className="ic-facts">
        <div><dt>Price</dt><dd className="mono">{fmtPrice(ipo.issuePrice)}</dd></div>
        <div><dt>Per lot</dt><dd className="mono">{fmtPrice(minInvest)}</dd></div>
        <div><dt>Size</dt><dd className="mono">{fmtCr(ipo.sizeCr)}</dd></div>
        <div><dt>Listing</dt><dd className="mono">{fmtDate(ipo.listingDate, false)}</dd></div>
      </dl>

      <div className="ic-foot">
        <div className="ic-sub"><span className="ic-label">Subscribed</span><SubBar value={ipo.subscription} /></div>
        <div className="ic-when"><StatusBadge status={ipo.status} /><span>{when}</span></div>
      </div>
    </Link>
  );
}
