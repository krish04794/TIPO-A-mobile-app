import { useEffect, useMemo, useState } from 'react';
import type { SeriesMarker, Time } from 'lightweight-charts';
import type { CandleResponse, IpoDetail, Level } from '../types';
import { usePoll } from '../lib/api';
import { useLevels } from '../lib/store';
import { detectLevels, round } from '../lib/levels';
import { toWeekly } from '../lib/market';
import { daysBetween, fmtDate, fmtDateTime, fmtNum, fmtPct, fmtVol, isoToSec, secToIso, todayIST } from '../lib/format';
import { COLORS } from '../theme';
import { uid } from '../lib/random';
import TradingChart, { type RefLine } from './TradingChart';
import LevelsPanel from './LevelsPanel';
import Segmented from './Segmented';
import ListingCountdown from './ListingCountdown';
import { useEscape } from './GmpPanel';

type Interval = '5m' | '15m' | '1h' | '1D' | '1W';
type Range = 'L' | '5D' | '1M' | '3M' | '1Y' | 'ALL';
const RANGE_DAYS: Record<Range, number> = { L: 1, '5D': 7, '1M': 31, '3M': 92, '1Y': 366, ALL: 1e5 };
const API_INTERVAL: Record<Interval, string> = { '5m': '5m', '15m': '15m', '1h': '1h', '1D': '1d', '1W': '1d' };

interface Props {
  ipo: IpoDetail;
  expectedListing?: number | null;
  onLevels: (levels: Level[]) => void;
  onQuote: (q: { price: number | null; marketTime?: number | null }) => void;
}

export default function PricePanel(props: Props) {
  const { ipo } = props;
  if (ipo.status !== 'listed') {
    return (
      <section className="card chart-card">
        <header className="card-head">
          <div>
            <div className="eyebrow">Post-listing · {ipo.board === 'Mainboard' ? 'NSE / BSE' : ipo.board}</div>
            <h2 className="card-title">Listing price action</h2>
          </div>
        </header>
        <ListingCountdown ipo={ipo} expectedListing={props.expectedListing} />
      </section>
    );
  }
  return <ListedChart {...props} />;
}

function ListedChart({ ipo, expectedListing, onLevels, onQuote }: Props) {
  const ageDays = ipo.listingDate ? daysBetween(ipo.listingDate, todayIST()) : 999;
  const [interval, setInterval] = useState<Interval>(ageDays <= 10 ? '15m' : '1D');
  const [range, setRange] = useState<Range>(ageDays <= 10 ? 'ALL' : '3M');
  const [addMode, setAddMode] = useState(false);
  const [lv, setLv] = useLevels(ipo.id, 'price');
  useEscape(addMode, () => setAddMode(false));

  const intraday = interval === '5m' || interval === '15m' || interval === '1h';
  const ticker = ipo.yahooTicker;
  const url = ticker && ipo.listingDate ? `/api/candles/${encodeURIComponent(ticker)}?interval=${API_INTERVAL[interval]}&from=${ipo.listingDate}` : null;
  const q = usePoll<CandleResponse>(url, intraday ? 60_000 : 5 * 60_000);

  useEffect(() => {
    if (q.data) onQuote({ price: q.data.price });
  }, [q.data?.price]); // eslint-disable-line react-hooks/exhaustive-deps

  const candles = useMemo(() => {
    const raw = q.data?.candles ?? [];
    if (!raw.length || !ipo.listingDate) return raw;
    const start = isoToSec(ipo.listingDate);
    const end = start + RANGE_DAYS[range] * 86400;
    const inRange = raw.filter((c) => c.t >= start && c.t < end);
    return interval === '1W' ? toWeekly(inRange) : inRange;
  }, [q.data, range, interval, ipo.listingDate]);

  const auto = useMemo(() => detectLevels(candles.map((c) => ({ high: c.h, low: c.l, close: c.c }))), [candles]);
  const shown = useMemo(() => [...lv.manual, ...(lv.showAuto ? auto : [])], [lv, auto]);
  useEffect(() => { onLevels(shown); }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const issue = ipo.issuePrice ?? 0;
  const refLines: RefLine[] = useMemo(() => {
    const r: RefLine[] = [];
    if (issue) r.push({ price: issue, title: 'Issue', color: COLORS.ref });
    if (expectedListing != null) r.push({ price: expectedListing, title: 'GMP-implied', color: COLORS.gmp });
    return r;
  }, [issue, expectedListing]);

  const markers = useMemo<SeriesMarker<Time>[]>(
    () => (candles.length && ipo.listingDate && candles[0].t < isoToSec(ipo.listingDate) + 86400
      ? [{ time: candles[0].t as Time, position: 'aboveBar', color: COLORS.accent, shape: 'arrowDown', text: 'Listing' }]
      : []),
    [candles, ipo.listingDate],
  );

  const last = candles[candles.length - 1];
  const step = Math.max(0.05, issue * 0.004);
  const intradayLimited = intraday && ageDays > 58;

  return (
    <section className="card chart-card">
      <header className="card-head">
        <div>
          <div className="eyebrow">Post-listing · {ticker ?? ipo.symbol ?? '—'}</div>
          <h2 className="card-title">Listing price action</h2>
        </div>
        <div className="card-actions">
          {q.data && <span className="live-chip"><i className={q.data.stale ? 'off' : ''} />{q.data.stale ? 'Cached' : 'Yahoo Finance'} · {relShort(q.receivedAt)}</span>}
        </div>
      </header>

      <div className="toolbar">
        <Segmented value={range} onChange={setRange} label="Range since listing"
          options={[['L', 'Listing day'], ['5D', '5D'], ['1M', '1M'], ['3M', '3M'], ['1Y', '1Y'], ['ALL', 'All']]} />
        <Segmented value={interval} onChange={setInterval} label="Candle interval"
          options={[['5m', '5m'], ['15m', '15m'], ['1h', '1h'], ['1D', '1D'], ['1W', '1W']]} />
      </div>

      {!ticker ? (
        <div className="chart-empty" style={{ height: 400 }}>
          <div className="empty-ring">?</div>
          <div className="empty-title">Ticker not found on Yahoo Finance</div>
          <p>Listed{ipo.listingDate ? ` on ${fmtDate(ipo.listingDate)}` : ''}{ipo.symbol ? ` as ${ipo.symbol}` : ''}, but no matching Yahoo symbol responded. Some BSE SME scrips aren't carried.</p>
        </div>
      ) : q.loading && !q.data ? (
        <div className="chart-empty skeleton" style={{ height: 400 }}><p>Loading candles…</p></div>
      ) : q.error && !q.data ? (
        <div className="chart-empty" style={{ height: 400 }}>
          <div className="empty-title">Market data unavailable</div><p>{q.error}</p>
          <button className="btn sm" onClick={q.refresh}>Retry</button>
        </div>
      ) : candles.length === 0 ? (
        <div className="chart-empty" style={{ height: 400 }}>
          <p>{intradayLimited ? 'Intraday candles are only available for the last ~60 days. Switch to 1D or 1W.' : 'No candles in this range yet.'}</p>
        </div>
      ) : (
        <TradingChart
          kind="candle"
          volume
          candles={candles}
          intraday={intraday}
          levels={shown}
          refLines={refLines}
          markers={markers}
          addMode={addMode}
          fitKey={`${ipo.id}-${interval}-${range}`}
          onPick={(price) => {
            setLv({ ...lv, manual: [...lv.manual, { id: uid(), price: round(price), band: round(step), source: 'manual', kind: last && price > last.c ? 'resistance' : 'support' }] });
            setAddMode(false);
          }}
          legend={(i) => {
            const c = candles[i];
            if (!c) return null;
            const prev = i > 0 ? candles[i - 1].c : issue || c.o;
            const chg = ((c.c - prev) / prev) * 100;
            return (
              <>
                <span className="lg-date">{intraday ? fmtDateTime(c.t) : fmtDate(secToIso(c.t))}{interval === '1W' ? ' (wk)' : ''}</span>
                <span>O <b>{fmtNum(c.o)}</b></span><span>H <b>{fmtNum(c.h)}</b></span>
                <span>L <b>{fmtNum(c.l)}</b></span><span>C <b>{fmtNum(c.c)}</b></span>
                <span className={chg >= 0 ? 'pos' : 'neg'}>{fmtPct(chg, 2)}</span>
                <span className="muted">Vol {fmtVol(c.v)}</span>
              </>
            );
          }}
        />
      )}

      <LevelsPanel
        auto={auto}
        state={lv}
        onChange={setLv}
        lastPrice={last?.c}
        unit="price ₹"
        defaultBand={round(step)}
        addMode={addMode}
        setAddMode={setAddMode}
        disabled={!candles.length}
      />
    </section>
  );
}

function relShort(ms: number | null) {
  if (!ms) return '';
  const s = Math.round((Date.now() - ms) / 1000);
  return s < 60 ? 'now' : `${Math.floor(s / 60)}m`;
}
