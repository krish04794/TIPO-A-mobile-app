// Admin API client. The token is kept for the browser session only.
const KEY = 'tipo.adminToken';

export const getToken = () => {
  try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; }
};
export const setToken = (t: string) => {
  try { if (t) sessionStorage.setItem(KEY, t); else sessionStorage.removeItem(KEY); } catch { /* ignore */ }
};

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    method: init.method ?? 'GET',
    headers: { Authorization: `Bearer ${getToken()}`, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || `HTTP ${res.status}`), { status: res.status });
  return json as T;
}

export interface SubSector { id: string; name: string; keywords: string[]; companyCount: number }
export interface Sector { id: string; name: string; description: string; icon: string; keywords: string[]; companyCount: number; ipoCount: number; subSectors: SubSector[] }
export interface AdminIpo {
  id: string; source: 'feed' | 'manual'; name: string; companyName: string | null; board: 'Mainboard' | 'SME' | null; exchange: string | null;
  status: string; issuePrice: number | null; priceBand: string | null; issueSizeCr: number | null; lot: number | null;
  openDate: string | null; closeDate: string | null; listingDate: string | null; industry: string | null;
  sectorId: string | null; sectorName: string | null; subSectorId: string | null; subSectorName: string | null; classifiedBy: 'auto' | 'admin' | null;
  symbol: string | null; logo: string | null; sourceUrl: string | null;
  auto: { sectorId: string; subSectorId: string | null; matchedOn: string; keyword?: string } | null;
  admin: { sectorId?: string | null; subSectorId?: string | null; board?: string | null; proposedSymbol?: string | null; logo?: string | null };
  peers: string[]; published: boolean; rhpPeers: number;
}
export interface AdminCompany { id: string; name: string; seedName: string; ticker: string; exchange: string; sectorId: string; subSectorId: string | null; dataStatus: string; marketCap: number | null; lastUpdated: string | null; logo: string | null }
export interface Overview { sectors: Sector[]; ipos: AdminIpo[]; companies: AdminCompany[] }
export interface FinRecord {
  _id: string; entity: string; refId: string; period: string; periodLabel: string; periodEnd: string | null; annual: boolean; statement: string;
  metrics: Record<string, number | null>; notes?: Record<string, string>; source: string; sourceUrl: string | null; origin: 'auto' | 'admin'; updatedAt: string;
}

export const METRIC_FIELDS: [string, string][] = [
  ['revenue', 'Revenue (₹ Cr)'], ['revenueGrowth', 'Revenue growth %'], ['pat', 'PAT (₹ Cr)'], ['eps', 'EPS (₹)'],
  ['roe', 'ROE %'], ['roce', 'ROCE %'], ['pe', 'P/E (x)'], ['pb', 'P/B (x)'], ['debtToEquity', 'Debt/Equity (x)'],
  ['opm', 'Operating margin %'], ['npm', 'Net margin %'], ['marketCap', 'Market cap (₹ Cr)'], ['promoterHolding', 'Promoter holding %'],
];
