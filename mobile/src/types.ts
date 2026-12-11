export type Status = 'upcoming' | 'open' | 'closed' | 'listed';

export interface IpoSummary {
  id: number;
  slug: string;
  name: string;
  board: string; // "Mainboard" | "NSE SME" | "BSE SME" | "SME"
  sme: boolean;
  status: Status;
  gmp?: number | null;
  gmpPct?: number | null;
  gmpLow?: number | null;
  gmpHigh?: number | null;
  rating?: number;
  subscription?: number | null;
  issuePrice?: number | null;
  sizeCr?: number | null;
  lot?: number | null;
  openDate?: string | null;
  closeDate?: string | null;
  allotmentDate?: string | null;
  listingDate?: string | null;
  gmpUpdated?: string | null;
  anchor?: boolean | null;
  symbol?: string | null;
  bseCode?: string | null;
  listingPrice?: number | null;
  listingGainPct?: number | null;
  listingDayClose?: number | null;
  ltp?: number | null;
  spark?: number[];
  sourceUrl: string;
}

export interface Catalogue {
  fetchedAt: string;
  source: string;
  stale?: boolean;
  ipos: IpoSummary[];
}

/** GMP quote; `t` is epoch seconds in IST wall-clock (displayed as-is). */
export interface Tick {
  t: number;
  gmp: number;
}

export interface IpoDetail extends IpoSummary {
  companyName?: string | null;
  sector?: string | null;
  category?: string | null;
  priceLow?: number | null;
  priceHigh?: number | null;
  priceBand?: string | null;
  faceValue?: number | null;
  refundDate?: string | null;
  creditDate?: string | null;
  anchorDate?: string | null;
  listingAt?: string | null;
  website?: string | null;
  peRatio?: number | null;
  marketCapCr?: number | null;
  promoterPre?: number | null;
  promoterPost?: number | null;
  sourceUpdated?: string | null;
  fetchedAt: string;
  stale?: boolean;
  yahooTicker?: string | null;
  ticks: Tick[];
}

/** OHLCV bar; `t` is epoch seconds in IST wall-clock. */
export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface CandleResponse {
  ticker: string;
  interval: string;
  candles: Candle[];
  price: number | null;
  fetchedAt: string;
  stale?: boolean;
}

export type LevelKind = 'support' | 'resistance';

export interface Level {
  id: string;
  price: number;
  kind: LevelKind;
  label?: string;
  band: number;
  source: 'auto' | 'manual';
  touches?: number;
}
