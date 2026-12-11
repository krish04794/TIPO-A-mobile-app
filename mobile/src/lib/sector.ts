import Feather from '@expo/vector-icons/Feather';
import type { Status } from '../types';

export const sectorIcon = (name: string) => (name in Feather.glyphMap ? (name as keyof typeof Feather.glyphMap) : 'grid');

export type Basis = 'reported' | 'interim' | 'market' | 'issue' | 'ownership';

export interface MetricValue {
  value: number;
  period: string;
  periodEnd: string | null;
  basis: Basis;
  note: string | null;
  source: string;
  sourceUrl: string | null;
  statement: string | null;
  origin: 'auto' | 'admin';
}

export type Metrics = Partial<Record<MetricKey | 'price' | 'epsPost' | 'promoterHoldingPost', MetricValue>>;

export interface SectorSummary {
  id: string;
  name: string;
  description: string;
  icon: string;
  companyCount: number;
  ipoCount: number;
  subSectors: { id: string; name: string; companyCount: number }[];
}

export interface CompanyCard {
  id: string;
  name: string;
  ticker: string;
  exchange: string;
  sectorId: string;
  sectorName: string | null;
  subSectorId: string | null;
  subSectorName: string | null;
  logo: string | null;
  dataStatus: 'pending' | 'ok' | 'not_found';
  isBank: boolean;
  statement: string | null;
  metrics: Metrics;
}

export interface SectorIpo {
  id: string;
  name: string;
  companyName: string | null;
  board: 'Mainboard' | 'SME' | null;
  exchange: string | null;
  status: Status;
  issuePrice: number | null;
  priceBand: string | null;
  issueSizeCr: number | null;
  listingDate: string | null;
  openDate: string | null;
  closeDate: string | null;
  industry: string | null;
  sectorId: string | null;
  sectorName: string | null;
  subSectorId: string | null;
  subSectorName: string | null;
  classifiedBy: 'auto' | 'admin' | null;
  symbol: string | null;
  logo: string | null;
  hasFinancials?: boolean;
  sourceUrl?: string | null;
  metrics?: Metrics;
}

export interface SectorDetail {
  id: string;
  name: string;
  description: string;
  icon: string;
  subSectors: { id: string; name: string }[];
  companies: CompanyCard[];
  ipos: SectorIpo[];
  pending: number;
}

export interface IpoComparison {
  ipo: SectorIpo & { metrics: Metrics };
  candidates: { id: string; name: string; ticker: string; exchange: string; subSectorName: string | null; reason: 'admin' | 'rhp' | 'sub-sector' | 'sector'; dataStatus: string }[];
  selected: string[];
  peers: CompanyCard[];
  rhpPeers: null | {
    asOf: string | null;
    source: string;
    issuer: RhpPeer | null;
    rows: (RhpPeer & { companyId: string | null; ticker: string | null })[];
  };
}

export interface RhpPeer { name: string; epsBasic: number | null; epsDiluted: number | null; nav: number | null; pe: number | null; ronw: number | null; pb: number | null }

/* ---------------- metric catalogue ---------------- */

export type MetricKey = 'marketCap' | 'revenue' | 'revenueGrowth' | 'pat' | 'eps' | 'pe' | 'pb' | 'roe' | 'roce' | 'debtToEquity' | 'opm' | 'npm' | 'promoterHolding';
type Unit = 'cr' | 'pct' | 'x' | 'rs';

export interface MetricDef { key: MetricKey; label: string; unit: Unit; help: string }

export const METRIC_GROUPS: { title: string; note?: string; metrics: MetricDef[] }[] = [
  {
    title: 'Size & growth',
    metrics: [
      { key: 'marketCap', label: 'Market cap', unit: 'cr', help: 'Company size. For an IPO: post-issue value at the upper price band.' },
      { key: 'revenue', label: 'Revenue', unit: 'cr', help: 'Annual revenue (total income for IPOs, per the RHP).' },
      { key: 'revenueGrowth', label: 'Revenue growth', unit: 'pct', help: 'Year-on-year change in revenue.' },
      { key: 'pat', label: 'Net profit (PAT)', unit: 'cr', help: 'Profit after tax for the year.' },
    ],
  },
  {
    title: 'Profitability',
    metrics: [
      { key: 'opm', label: 'Operating margin', unit: 'pct', help: 'Operating profit ÷ revenue. For IPOs: EBITDA margin from the RHP.' },
      { key: 'npm', label: 'Net profit margin', unit: 'pct', help: 'Net profit ÷ revenue.' },
      { key: 'roe', label: 'ROE', unit: 'pct', help: 'Return on equity.' },
      { key: 'roce', label: 'ROCE', unit: 'pct', help: 'Return on capital employed.' },
      { key: 'eps', label: 'EPS', unit: 'rs', help: 'Earnings per share. For IPOs: pre-issue EPS.' },
    ],
  },
  {
    title: 'Valuation',
    note: 'IPO valuations are at the issue price (upper band); listed peers are at today\'s market price. They are shown together for context, not as like-for-like.',
    metrics: [
      { key: 'pe', label: 'P/E ratio', unit: 'x', help: 'Price ÷ earnings per share.' },
      { key: 'pb', label: 'P/B ratio', unit: 'x', help: 'Price ÷ book value per share.' },
    ],
  },
  {
    title: 'Leverage & ownership',
    metrics: [
      { key: 'debtToEquity', label: 'Debt-to-equity', unit: 'x', help: 'Borrowings ÷ shareholders\' equity. Not meaningful for banks.' },
      { key: 'promoterHolding', label: 'Promoter holding', unit: 'pct', help: 'Share of equity held by promoters. For IPOs: pre-issue (post-issue shown alongside).' },
    ],
  },
];

export const ALL_METRICS = METRIC_GROUPS.flatMap((g) => g.metrics);

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

export function fmtMetric(v: number | null | undefined, unit: Unit, compact = false): string {
  if (v == null || !isFinite(v)) return 'N/A';
  switch (unit) {
    case 'cr':
      if (compact && Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(2)} L Cr`;
      if (compact && Math.abs(v) >= 1e3) return `₹${inr.format(Math.round(v))} Cr`;
      return `₹${inr.format(v)} Cr`;
    case 'pct':
      return `${v.toFixed(1)}%`;
    case 'x':
      return `${v.toFixed(Math.abs(v) >= 10 ? 1 : 2)}×`;
    case 'rs':
      return `₹${inr.format(v)}`;
  }
}

/** Short tag for where a figure comes from: "FY26", "Issue", "Mkt 8 Dec", "H1". */
export function periodTag(m?: MetricValue): string {
  if (!m) return '';
  if (m.basis === 'issue') return 'Issue';
  if (m.basis === 'ownership') return 'Pre-issue';
  if (m.basis === 'market') {
    const d = m.periodEnd ? new Date(m.periodEnd + 'T00:00:00Z') : null;
    return d ? `Mkt ${d.getUTCDate()} ${d.toLocaleString('en-IN', { month: 'short', timeZone: 'UTC' })}` : 'Market';
  }
  const fy = m.period.match(/^FY(\d{4})$/);
  if (fy) return `FY${fy[1].slice(2)}`;
  if (m.basis === 'interim') return 'Interim';
  return m.period;
}

export const SOURCE_SHORT = (s: string) => (/screener/i.test(s) ? 'Screener.in' : /rhp|prospectus/i.test(s) ? 'RHP' : s);
