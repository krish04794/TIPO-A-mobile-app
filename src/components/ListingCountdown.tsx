import { useEffect, useState } from 'react';
import type { IpoDetail } from '../types';
import { fmtDate, fmtDay, fmtPct, fmtPrice, fmtSigned, signClass, todayIST } from '../lib/format';

/** Placeholder for the post-listing chart until the stock trades: the listing date, a live countdown and the GMP-implied open. */
export default function ListingCountdown({ ipo, expectedListing }: { ipo: IpoDetail; expectedListing?: number | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const listing = ipo.listingDate;
  // Indian exchanges open the special pre-open session for new listings at 10:00 IST
  const target = listing ? Date.parse(`${listing}T10:00:00+05:30`) : null;
  const left = target ? Math.max(0, target - now) : null;
  const d = left != null ? Math.floor(left / 86_400_000) : 0;
  const h = left != null ? Math.floor((left % 86_400_000) / 3_600_000) : 0;
  const m = left != null ? Math.floor((left % 3_600_000) / 60_000) : 0;
  const s = left != null ? Math.floor((left % 60_000) / 1000) : 0;
  const issue = ipo.issuePrice ?? 0;
  const gain = expectedListing != null && issue ? ((expectedListing - issue) / issue) * 100 : null;
  const perLot = expectedListing != null && ipo.lot ? (expectedListing - issue) * ipo.lot : null;
  const today = todayIST();

  const steps: [string, string | null | undefined][] = [
    ['Bidding opens', ipo.openDate],
    ['Bidding closes', ipo.closeDate],
    ['Allotment', ipo.allotmentDate],
    ['Refunds', ipo.refundDate],
    ['Demat credit', ipo.creditDate],
    ['Listing', ipo.listingDate],
  ];

  return (
    <div className="countdown">
      <div className="countdown-grid" aria-hidden />
      <div className="countdown-body">
        <div className="eyebrow muted-eyebrow">Not listed yet · candles start at listing</div>
        <div className="countdown-date">
          {listing ? (
            <>
              <span className="cd-day">{fmtDay(listing)}</span>
              <span className="cd-big">{fmtDate(listing, false)}</span>
              <span className="cd-year">{listing.slice(0, 4)}</span>
            </>
          ) : <span className="cd-big">Listing date TBA</span>}
        </div>
        {left != null && left > 0 && (
          <div className="cd-clock mono" role="timer" aria-label="Time to listing">
            {[[d, 'days'], [h, 'hrs'], [m, 'min'], [s, 'sec']].map(([v, l]) => (
              <div key={l as string}><b>{String(v).padStart(2, '0')}</b><span>{l}</span></div>
            ))}
          </div>
        )}
        {left === 0 && <div className="cd-note">Listing session is live today — candles appear once the first trade prints.</div>}

        <div className="cd-stats">
          <div><span>GMP-implied open</span><b className="mono">{fmtPrice(expectedListing)}</b></div>
          <div><span>Implied listing gain</span><b className={`mono ${signClass(gain)}`}>{fmtPct(gain)}</b></div>
          <div><span>Est. P&amp;L per lot</span><b className={`mono ${signClass(perLot)}`}>{fmtSigned(perLot)}</b></div>
        </div>

        <ol className="cd-steps">
          {steps.filter(([, dt]) => dt).map(([label, dt]) => (
            <li key={label} className={dt! <= today ? 'done' : ''}>
              <i /> <span>{label}</span> <b className="mono">{fmtDate(dt, false)}</b>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
