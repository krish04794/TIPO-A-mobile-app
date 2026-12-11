import { Link } from 'react-router-dom';

export default function About() {
  return (
    <main className="page narrow">
      <nav className="crumbs"><Link to="/">Dashboard</Link><span>/</span><span>Methodology</span></nav>
      <article className="card prose">
        <div className="eyebrow">Methodology</div>
        <h1>Data sources & how the analysis works</h1>

        <h2>Grey Market Premium (live)</h2>
        <p>
          GMP is an unofficial, over-the-counter quote; no exchange publishes it. Tipo's server reads the public
          <a href="https://www.investorgain.com/report/live-ipo-gmp/331/" target="_blank" rel="noreferrer"> investorgain.com live GMP report</a> and each IPO's GMP page,
          which carries every intraday quote with its timestamp (typically one every 30–60 minutes while the IPO is active).
          The server refreshes the catalogue every 10 minutes, re-reads active IPOs' quote histories in the background, and stores every quote it has ever seen on disk,
          so history keeps accumulating even if the source trims it. Times are shown in IST.
        </p>

        <h2>Listings & post-listing prices</h2>
        <p>
          Recently listed IPOs, their NSE symbols and listing prices come from investorgain's GMP performance tracker. Candles come from Yahoo Finance's public chart API:
          <code>SYMBOL.NS</code> for mainboard, <code>SYMBOL-SM.NS</code> for NSE Emerge (SME) and <code>CODE.BO</code> for BSE. Intraday 5m / 15m candles are
          available for roughly the last 60 days, hourly for two years, and daily for the full history. Until an IPO lists, its price chart shows the listing date and a countdown to the 10:00 IST listing session.
        </p>

        <h2>Support & resistance detection</h2>
        <ol>
          <li><b>Pivots.</b> A bar is a pivot high if its high is the highest of the <i>w</i> bars on either side (pivot low likewise). <i>w</i> adapts to the number of bars: 1 for short series, up to 4 for long ones.</li>
          <li><b>Clustering.</b> Pivots within a tolerance (6% of the range for short series, 2.5% for long) merge into one level whose zone spans the cluster.</li>
          <li><b>Ranking.</b> The six levels with the most touches (then most recent) are kept. Levels below the latest value are support, above are resistance.</li>
        </ol>
        <p>On the GMP chart you can detect on individual quotes or on daily GMP OHLC bars. Pin an auto level (⇪) to make it editable; manual levels are stored in your browser.</p>

        <h2>Comparing the two markets</h2>
        <p>
          The charts keep independent scales and time axes. Switch the GMP chart to <i>Implied</i> (issue price + GMP) to read it in share-price terms;
          the <i>Level confluence</i> table matches each GMP level to the nearest post-listing level and flags gaps under 3%.
          The dashboard's <i>Did the GMP call it?</i> chart plots final GMP % against the actual listing gain for every recent listing.
        </p>

        <p className="muted small">For research and education only. Grey-market activity is unregulated. Not investment advice.</p>
      </article>
    </main>
  );
}
