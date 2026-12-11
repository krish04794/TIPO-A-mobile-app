import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { usePoll } from '../../../src/lib/api';
import { fmtDate } from '../../../src/lib/format';
import { fmtMetric, type IpoComparison } from '../../../src/lib/sector';
import { C, FONT, R, S } from '../../../src/theme';
import { Avatar, Card, EmptyState, ErrorState, Skeleton, StatusBadge, Txt } from '../../../src/components/ui';
import { ComparisonView, type Entity } from '../../../src/components/compare';

const MAX_PEERS = 5;
const REASON: Record<string, string> = { admin: 'Curated', rhp: 'Named in RHP', 'sub-sector': 'Same sub-sector', sector: 'Same sector' };

export default function IpoCompareScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [chosen, setChosen] = useState<string[] | null>(null); // null = server's suggested peers
  const path = `/api/sector-ipos/${id}/compare${chosen ? `?peers=${chosen.join(',')}` : ''}`;
  const q = usePoll<IpoComparison>(path, 10 * 60_000, { keepPrevious: true });
  const d = q.data;
  const selected = chosen ?? d?.selected ?? [];

  const toggle = (cid: string) => {
    const cur = selected;
    const next = cur.includes(cid) ? cur.filter((x) => x !== cid) : cur.length >= MAX_PEERS ? cur : [...cur, cid];
    setChosen(next);
  };

  const entities: Entity[] = useMemo(() => {
    if (!d) return [];
    return [
      { id: `ipo-${d.ipo.id}`, name: d.ipo.name, short: d.ipo.symbol ? `${d.ipo.symbol} (IPO)` : 'IPO', kind: 'ipo', metrics: d.ipo.metrics },
      ...d.peers.map((p) => ({ id: p.id, name: p.name, short: p.ticker, kind: 'company' as const, metrics: p.metrics })),
    ];
  }, [d]);

  return (
    <>
      <Stack.Screen options={{ title: 'IPO vs sector peers' }} />
      {q.loading && !d ? (
        <View style={{ padding: S.lg, gap: S.md }}><Skeleton h={170} r={R.lg} /><Skeleton h={60} r={R.md} /><Skeleton h={260} r={R.lg} /></View>
      ) : !d ? (
        <Card style={{ margin: S.lg }}><ErrorState message={q.error ?? 'IPO not found'} onRetry={q.refresh} /></Card>
      ) : (
        <ScrollView
          style={{ flex: 1, backgroundColor: C.bg }}
          contentContainerStyle={{ padding: S.lg, gap: S.lg, paddingBottom: S.xxl * 2 }}
          refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={C.primary} colors={[C.primary]} />}
        >
          {/* IPO summary */}
          <Card style={{ gap: S.md }}>
            <View style={st.row}>
              <Avatar name={d.ipo.name} size={48} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="h2" numberOfLines={2}>{d.ipo.name}</Txt>
                <Txt v="caption" color={d.ipo.symbol ? C.text : C.text3} style={{ fontFamily: FONT.semibold }}>{d.ipo.symbol ? `Proposed symbol: ${d.ipo.symbol}` : 'Symbol Not Announced'}</Txt>
              </View>
              <StatusBadge status={d.ipo.status} />
            </View>
            <View style={st.chipRow}>
              <View style={st.sectorChip}><Feather name="layers" size={12} color={C.primary} /><Txt v="caption" color={C.primary}>{d.ipo.sectorName ?? 'Sector pending'}{d.ipo.subSectorName ? ` › ${d.ipo.subSectorName}` : ''}</Txt></View>
              <View style={st.grey}><Txt v="caption" color={C.text2}>{d.ipo.board}</Txt></View>
              {d.ipo.priceBand ? <View style={st.grey}><Txt v="caption" color={C.text2}>₹{d.ipo.priceBand}</Txt></View> : null}
              {d.ipo.listingDate ? <View style={st.grey}><Txt v="caption" color={C.text2}>Lists {fmtDate(d.ipo.listingDate, false)}</Txt></View> : null}
            </View>
            <Txt v="caption" color={C.text2}>
              IPO figures: {d.ipo.metrics.revenue ? `${d.ipo.metrics.revenue.period}, ${d.ipo.metrics.revenue.statement?.toLowerCase() ?? 'restated'} (prospectus)` : 'not yet available from the prospectus'}. Valuation shown at the upper price band.
            </Txt>
          </Card>

          {/* Peer picker */}
          <View style={{ gap: S.sm }}>
            <View style={[st.row, { justifyContent: 'space-between' }]}>
              <Txt v="h3">Compare against</Txt>
              <Txt v="caption" color={C.text2}>{selected.length}/{MAX_PEERS} selected</Txt>
            </View>
            {d.candidates.length === 0 ? (
              <Card><EmptyState icon="users" title="No listed peers yet" body={d.ipo.sectorId ? 'No listed companies are assigned to this sector yet.' : 'This IPO is waiting for a sector to be assigned.'} /></Card>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm, paddingRight: S.lg }}>
                {d.candidates.map((c) => {
                  const on = selected.includes(c.id);
                  const full = !on && selected.length >= MAX_PEERS;
                  return (
                    <Pressable key={c.id} onPress={() => toggle(c.id)} disabled={full} style={[st.peer, on && st.peerOn, full && { opacity: 0.45 }]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${c.name}, ${REASON[c.reason]}`}>
                      <View style={st.row}>
                        <Feather name={on ? 'check-circle' : 'circle'} size={15} color={on ? C.primary : C.text3} />
                        <Txt v="caption" style={{ fontFamily: FONT.bold }} color={on ? C.primary : C.text}>{c.ticker}</Txt>
                      </View>
                      <Txt v="caption" color={C.text2} numberOfLines={1} style={{ maxWidth: 140 }}>{c.name}</Txt>
                      <Txt v="caption" color={c.reason === 'rhp' || c.reason === 'admin' ? C.success : C.text3} style={{ fontSize: 10.5 }}>{REASON[c.reason]}</Txt>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
            {q.refreshing && <Txt v="caption" color={C.primary}>Updating comparison…</Txt>}
          </View>

          {d.peers.length > 0 || Object.keys(d.ipo.metrics).length > 0 ? <ComparisonView entities={entities} /> : null}

          {d.rhpPeers && d.rhpPeers.rows.length > 0 && <RhpTable data={d.rhpPeers} />}
        </ScrollView>
      )}
    </>
  );
}

function RhpTable({ data }: { data: NonNullable<IpoComparison['rhpPeers']> }) {
  const cols: [keyof (typeof data.rows)[number], string, 'rs' | 'x' | 'pct'][] = [['epsBasic', 'EPS', 'rs'], ['nav', 'NAV', 'rs'], ['pe', 'P/E', 'x'], ['ronw', 'RoNW', 'pct'], ['pb', 'P/BV', 'x']];
  const rows = [...(data.issuer ? [{ ...data.issuer, companyId: null, ticker: null, issuer: true }] : []), ...data.rows.map((r) => ({ ...r, issuer: false }))];
  return (
    <Card style={{ gap: S.sm }} padded={false}>
      <View style={{ padding: S.lg, paddingBottom: 0, gap: 4 }}>
        <Txt v="h3">Peer comparison as disclosed in the RHP</Txt>
        <Txt v="caption" color={C.text2}>{data.asOf ? `As on ${data.asOf}. ` : ''}Figures exactly as published in the prospectus. Peer P/E there uses the share price on the date stated in the RHP, not today's.</Txt>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View style={{ paddingHorizontal: S.lg, paddingBottom: S.lg }}>
          <View style={[st.trow, st.thead]}>
            <Txt v="label" color={C.text3} style={{ width: 150 }}>Company</Txt>
            {cols.map(([, l]) => <Txt key={l} v="label" color={C.text3} style={st.tcell}>{l}</Txt>)}
          </View>
          {rows.map((r) => (
            <View key={r.name} style={[st.trow, r.issuer && { backgroundColor: C.primarySoft }]}>
              <View style={{ width: 150 }}>
                <Txt v="caption" style={{ fontFamily: FONT.semibold }} color={r.issuer ? C.primary : C.text} numberOfLines={2}>{r.name}</Txt>
                {!r.issuer && <Txt v="caption" color={C.text3} style={{ fontSize: 10.5 }}>{r.ticker ? `NSE: ${r.ticker}` : 'Not in TIPO database'}</Txt>}
              </View>
              {cols.map(([k, l, u]) => <Txt key={l} v="num" style={[st.tcell, { fontSize: 13 }]} color={r[k] == null ? C.text3 : C.text}>{fmtMetric(r[k] as number | null, u)}</Txt>)}
            </View>
          ))}
          <Txt v="caption" color={C.text3} style={{ marginTop: S.sm }}>Source: {data.source}</Txt>
        </View>
      </ScrollView>
    </Card>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sectorChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: R.pill, backgroundColor: C.primarySoft },
  grey: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: R.pill, backgroundColor: '#F1F5F9' },
  peer: { padding: S.md, borderRadius: R.md, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, gap: 3, minWidth: 120, minHeight: 72 },
  peerOn: { borderColor: C.primary, backgroundColor: '#F7FAFF' },
  trow: { flexDirection: 'row', alignItems: 'center', minHeight: 46, borderBottomWidth: 1, borderBottomColor: C.border, paddingHorizontal: 4 },
  thead: { minHeight: 34 },
  tcell: { width: 78, textAlign: 'right' },
});
