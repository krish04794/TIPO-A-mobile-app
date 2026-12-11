# Tipo Mobile

The Tipo IPO app for Android and iOS, built with React Native (Expo SDK 58, Expo Router). It uses the same live API as the web app (`../server`): live IPO list, intraday GMP history, and post-listing candles.

## Run it

1. **Start the API server** (repo root):
   ```bash
   cd ..
   npm run dev:api        # http://localhost:8787
   ```
2. **Start the app** (this folder):
   ```bash
   npm install
   npx expo start         # scan the QR code with Expo Go (Android / iOS)
   npx expo start --web   # or test in the browser at http://localhost:8081
   ```

On a phone with Expo Go, the app talks to `http://<your computer's LAN IP>:8787` automatically. The phone and computer must be on the same Wi-Fi network, and Windows Firewall must allow Node on port 8787. To point it at a deployed server, set `EXPO_PUBLIC_API_URL=https://your-server` before `expo start`.

## Screens

| Tab / screen | What it does |
|---|---|
| **Home** | Live status, search, stat tiles (open now, average GMP, listings this week, GMP hit-rate, average listing gain), a carousel of open IPOs, *Listing soon*, *Recently listed* |
| **IPOs** | Search, status filter chips with counts, Mainboard/SME switch, sort by date, GMP or listing gain |
| **Calendar** | Open and upcoming IPOs grouped by listing date |
| **Watchlist** | Starred IPOs, saved on the device |
| **IPO detail** | Live GMP header, estimated listing price and P&L per lot. **GMP chart** (each quote, or daily bars; ₹ or %; All / Bidding / 7D / 3D). **Listing chart** (15m / 1h / 1D / 1W candles with volume), or **a listing-date countdown before the IPO lists**. Support/resistance zones (auto, plus your own: tap *Add a level*, then the chart). Issue details, timeline, GMP quote log |
| **Sectors** | *IPO Comparison*: search pre-listing IPOs (sector, sub-sector, board, price band, listing date, status, symbol or "Symbol Not Announced"), then **Compare** to see the IPO side by side with listed peers (RHP-named peers first). *Explore Sectors*: sector cards, then a sector page with sub-sector filters, sorting (market cap, P/E, revenue growth, ROE, ROCE, D/E, net margin), filters, and multi-select company comparison. Comparisons offer bar charts or a table, show every value's period and source, and include the RHP's own peer table |
| **Methodology** | Data sources and how levels and accuracy are calculated (ⓘ on Home) |

Drag on any chart to scrub through values. Pull down on any screen to refresh. Data also refreshes by itself (list every 60 s, IPO every 2 min, intraday candles every 1 min) and pauses while the app is in the background.

## Design system (`src/theme.ts`)

| Token | Value |
|---|---|
| Primary | `#2563EB` |
| Secondary | `#0F172A` |
| Background | `#F8FAFC` |
| Card | `#FFFFFF` |
| Text / secondary text | `#111827` / `#64748B` |
| Success / Error | `#16A34A` / `#DC2626` |
| Font | Inter (400, 500, 600, 700) |
| Radius | 12–16 px |
| Buttons / touch targets | 48 px minimum |

Reusable components live in `src/components/`:
- `ui.tsx`: Txt (type scale), Card, Button, Tap (press feedback), StatusBadge, Chip, Segmented, FilterChips, Avatar, WatchStar, SectionHeader, EmptyState, ErrorState, Skeleton, FadeIn, LiveDot
- `charts.tsx`: LineChart, CandleChart, Sparkline
- `ipo.tsx`: IpoCard, IpoRow, StatTile, ListingCountdown

## Layout

```
app/                 Expo Router routes
  _layout.tsx        fonts, providers, stack
  (tabs)/            Home, IPOs (explore), Calendar, Watchlist + bottom tab bar
  ipo/[id].tsx       IPO detail
  about.tsx          methodology
src/
  theme.ts           design tokens
  lib/               API client + polling, watchlist / levels storage, levels detection, formatting
  components/        UI kit, charts, IPO components
```

## Build installable apps

Use EAS (no Xcode or Android Studio needed):
```bash
npx eas-cli@latest build --platform android   # .apk / .aab
npx eas-cli@latest build --platform ios
```
Before building, deploy the API server somewhere public and set `EXPO_PUBLIC_API_URL`, because the phone can't reach `localhost`.
