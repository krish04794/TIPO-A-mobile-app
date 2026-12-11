# Tipo — Live IPO GMP & Listing Analytics

A dashboard for Indian IPOs. It shows each IPO's **live grey-market premium (GMP)** next to how the stock **actually traded after listing**, and lets you mark support and resistance on both.

## Features

- **Dashboard**:
  - Headline stats: open, upcoming and listing this week; average GMP; average listing gain; how often GMP called the direction; average GMP error.
  - A card for each IPO open for bidding: live GMP, low/high range, trend line, subscription, countdown.
  - A listing calendar.
  - A *"Did the GMP call it?"* scatter plotting final GMP % against actual listing gain for about 100 recent listings.
- **Screener**: every tracked IPO, filterable by status and board (Mainboard / SME), sortable, with a watchlist.
- **IPO page**:
  - Header with the live GMP, estimated listing price and estimated profit per lot.
  - Key facts (price band, lot, issue size, subscription, P/E, promoter holding) and a timeline from anchor to listing.
  - **GMP chart**: every intraday quote, or daily GMP OHLC bars. Units in ₹, %, or implied share price. Ranges: All / Bidding / 7D / 3D / 1D.
  - **Listing chart**: 5m / 15m / 1h / 1D / 1W candles with volume. **Before listing it shows the listing date with a live countdown**, the GMP-implied opening price and the schedule.
  - Support/resistance on both charts: detected automatically and drawn as zones; you can also click to add your own, edit them or pin auto levels. Saved in your browser.
  - A level confluence table comparing GMP levels with post-listing levels, plus a log of every GMP quote.
- A live ticker tape, a Ctrl-K / `/` search, an IST clock showing whether NSE is open, and auto-refresh (catalogue every 60 s, charts every 1–2 min).

## Data sources (all free, no keys)

| Data | Source | Refresh |
|---|---|---|
| Live IPO list, current GMP, subscription, dates | investorgain.com live GMP report | 10 min (server) |
| Recently listed IPOs, NSE symbols, listing price | investorgain.com GMP performance tracker | 10 min |
| Intraday GMP history and IPO details | Data embedded in each IPO's investorgain page | 15 min for active IPOs |
| Post-listing OHLC | Yahoo Finance chart API (`SYM.NS`, `SYM-SM.NS` for NSE SME, `CODE.BO` for BSE) | 1–5 min |

The server caches everything in memory and on disk (`server/.data/`). It also keeps **every GMP quote it has ever seen**, so history keeps growing and the site still works if a source is briefly down. investorgain's robots.txt allows crawling, and requests are spaced out. Grey-market quotes are unofficial.

## Run

```bash
npm install
npm run dev          # API on :8787 + Vite on :5173 → open http://localhost:5173
```

Production build (one Node process serves the API and the built site):

```bash
npm run build
npm start            # http://localhost:8787
```

Deploy to any Node host (Render, Railway, Fly.io, a VPS). Static-only hosts won't work, because the server does the data fetching.

## Sector Analysis module

This module compares upcoming IPOs with listed companies in the same sector, and lets you explore and compare listed companies sector by sector. It uses reported fundamentals only. It is not a prediction or recommendation engine.

**Requires MongoDB.** The module uses `mongodb://127.0.0.1:27017/tipo` by default; set `MONGODB_URI` to change it. If MongoDB isn't running, the rest of Tipo still works and the module retries every minute.

### Data
| Data | Source | Notes |
|---|---|---|
| IPO financials | The IPO's prospectus (RHP), via its investorgain.com page | KPIs with "as of" dates, restated financials by period, issue valuation at the upper band, and the RHP's own peer table |
| Listed-company financials | Screener.in company pages (allowed by its robots.txt) | FY-labelled revenue, growth, PAT, EPS, margins, ROE, ROCE, debt-to-equity; current market cap, P/E, P/B, promoter holding |
| Sector classification | NSE industry label from the feed + keyword rules stored in MongoDB | Editable in the admin portal; admin overrides always win |

- Every figure is stored with its **period, basis, statement and source**. Derived ratios are labelled as derived.
- Nothing is estimated. Missing data shows as **N/A**.
- IPO valuation (at issue price) is always shown separately from peers' market valuation.
- Listed financials refresh at most once a day, one company at a time.
- Seed tickers are checked against the source. Any that don't resolve are hidden until corrected.

### Collections
`sectors` (a sub-sector is a sector with a `parentId`), `companies`, `ipos` (`feed` data + `auto` classification + `admin` overrides), and `financials` (one record per company or IPO per period, independent of the company record, with origin `auto` or `admin`).

### API
Public: `GET /api/sectors`, `/api/sectors/:id`, `/api/sector-ipos`, `/api/sector-ipos/:id/compare?peers=a,b`, `/api/companies/compare?ids=a,b`.
Admin (`Authorization: Bearer <token>`): `/api/admin/overview`, plus create, update and delete for `sectors`, `companies`, `ipos` and `financials`, and `POST /api/admin/reclassify`.

### Admin portal
Open **`/admin`** on the website (e.g. http://localhost:5173/admin in dev).
- **Sign-in token:** the API prints it at startup and stores it in `server/.data/admin-token.txt`. Set `ADMIN_TOKEN` to choose your own.
- **IPOs:** board, sector and sub-sector (required to publish), proposed symbol (only if officially announced), logo, curated peers, financial records with their source. You can also add IPOs manually.
- **Sectors:** add, edit or delete sectors and sub-sectors, and edit their classification keywords.
- **Listed companies:** add or edit (official ticker, exchange, sector, sub-sector), refresh financials, enter or override financial records.
- Changes show up in the mobile app on its next refresh.

## Layout

```
server/
  index.mjs          Express API: /api/ipos, /api/ipos/:id, /api/candles/:ticker; serves dist/ in production
  investorgain.mjs   live report + performance tracker + per-IPO page parsing, caching, background refresh
  yahoo.mjs          candles (intraday/daily), ticker resolution
  store.mjs          memory + disk cache, GMP quote accumulation
src/
  pages/             Dashboard, Screener, IpoPage, About (methodology)
  components/        AppShell (sidebar, top bar, ticker tape, search), TradingChart, GmpPanel,
                     PricePanel, ListingCountdown, LevelsPanel, AccuracyScatter, IpoCard, …
  lib/               api polling, levels detection, formatting, persistence
```

If investorgain changes its page layout, the parsers in `server/investorgain.mjs` are the place to update. They log a warning, and the server keeps serving the last good data.

Not investment advice.
