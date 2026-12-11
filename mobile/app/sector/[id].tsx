import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePoll } from '../../src/lib/api';
import { fmtMetric, periodTag, sectorIcon, type CompanyCard, type MetricKey, type SectorDetail } from '../../src/lib/sector';
import { C, FONT, R, S, shadow } from '../../src/theme';
import { Avatar, Button, Card, EmptyState, ErrorState, FilterChips, Skeleton, StatusBadge, Tap, Txt } from '../../src/components/ui';

type SortKey = Extract<MetricKey, 'marketCap' | 'pe' | 'revenueGrowth' | 'roe' | 'roce' | 'debtToEquity' | 'npm'>;
const SORTS: [SortKey, string, 'cr' | 'pct' | 'x'][] = [
  ['marketCap', 'Market cap', 'cr'], ['pe', 'P/E', 'x'], ['revenueGrowth', 'Revenue growth', 'pct'], ['roe', 'ROE', 'pct'],
  ['roce', 'ROCE', 'pct'], ['debtToEquity', 'Debt/Equity', 'x'], ['npm', 'Net margin', 'pct'],
];
const MAX = 6;

export default function SectorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const q = usePoll<SectorDetail>(`/api/sectors/${id}`, 45_000);
  const [sub, setSub] = useState('all');
  const [sort, setSort] = useState<SortKey>('marketCap');
  const [desc, setDesc] = useState(true);
  const [filter, setFilter] = useState<'all' | 'profitable' | 'lowdebt'>('all');
  const [picked, setPicked] = useState<string[]>([]);
  const d = q.data;

  const rows = useMemo(() => {
    if (!d) return [];
    const val = (c: CompanyCard) => c.metrics[sort]?.value;
    return d.companies
      .filter((c) => sub === 'all' || c.subSectorId === sub)
      .filter((c) => filter === 'all' || (filter === 'profitable' ? (c.metrics.pat?.value ?? 0) > 0 : (c.metrics.debtToEquity?.value ?? Infinity) < 0.5))
      .sort((a, b) => {
        const x = val(a);
        const y = val(b);
        if (x == null && y == null) return 0;
        if (x == null) return 1; // N/A always last
        if (y == null) return -1;
        return desc ? y - x : x - y;
      });
  }, [d, sub, sort, desc, filter]);

  const toggle = (cid: string) => setPicked((p) => (p.includes(cid) ? p.filter((x) => x !== cid) : p.length >= MAX ? p : [...p, cid]));
  const sortDef = SORTS.find((s) => s[0] === sort)!;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: d?.name ?? 'Sector' }} />
      {q.loading && !d ? (
        <View style={{ padding: S.lg, gap: S.md }}><Skeleton h={120} r={R.lg} />{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={84} r={R.md} />)}</View>
      ) : !d ? (
        <Card style={{ margin: S.lg }}><ErrorState message={q.error ?? 'Sector not found'} onRetry={q.refresh} /></Card>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: S.lg, gap: S.sm, paddingBottom: 120 + insets.bottom }}
          refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={C.primary} colors={[C.primary]} />}
          ListHeaderComponent={
            <View style={{ gap: S.lg, marginBottom: S.sm }}>
              <Card style={{ gap: S.sm }}>
                <View style={st.row}>
                  <View style={st.iconBox}><Feather name={sectorIcon(d.icon)} size={20} color={C.primary} /></View>
                  <View style={{ flex: 1 }}>
                    <Txt v="h2">{d.name}</Txt>
                    <Txt v="caption" color={C.text2}>{d.companies.length} listed companies · {d.subSectors.length} sub-sectors</Txt>
                  </View>
                </View>
                {d.description ? <Txt v="small" color={C.text2}>{d.description}</Txt> : null}
                {d.pending > 0 && (
                  <View style={st.notice}>
                    <Feather name="loader" size={13} color={C.primary} />
                    <Txt v="caption" color={C.primary} style={{ flex: 1 }}>Fetching reported financials for {d.pending} compan{d.pending > 1 ? 'ies' : 'y'}. This list updates by itself.</Txt>
                  </View>
                )}
              </Card>

              {d.ipos.length > 0 && (
                <View style={{ gap: S.sm }}>
                  <Txt v="label" color={C.text2}>Upcoming IPOs in this sector</Txt>
                  {d.ipos.map((i) => (
                    <Tap key={i.id} role="link" onPress={() => router.push(`/compare/ipo/${i.id}`)} style={st.ipoRow} accessibilityLabel={`Compare ${i.name}`}>
                      <Avatar name={i.name} size={32} />
                      <View style={{ flex: 1 }}>
                        <Txt v="bodyStrong" style={{ fontSize: 14 }} numberOfLines={1}>{i.name}</Txt>
                        <Txt v="caption" color={C.text2}>{i.board} · {i.symbol ?? 'Symbol Not Announced'}</Txt>
                      </View>
                      <StatusBadge status={i.status} />
                      <Feather name="chevron-right" size={18} color={C.text3} />
                    </Tap>
                  ))}
                </View>
              )}

              <View style={{ gap: S.sm }}>
                <Txt v="label" color={C.text2}>Sub-sector</Txt>
                <FilterChips value={sub} onChange={setSub} options={[['all', 'All'], ...d.subSectors.map((s) => [s.id, s.name] as [string, string])]} />
              </View>
              <View style={{ gap: S.sm }}>
                <View style={[st.row, { justifyContent: 'space-between' }]}>
                  <Txt v="label" color={C.text2}>Sort by</Txt>
                  <Pressable onPress={() => setDesc(!desc)} hitSlop={8} style={[st.row, { gap: 4, minHeight: 32 }]} accessibilityRole="button" accessibilityLabel={desc ? 'Sorted high to low' : 'Sorted low to high'}>
                    <Feather name={desc ? 'arrow-down' : 'arrow-up'} size={14} color={C.primary} />
                    <Txt v="caption" color={C.primary} style={{ fontFamily: FONT.semibold }}>{desc ? 'High → low' : 'Low → high'}</Txt>
                  </Pressable>
                </View>
                <FilterChips value={sort} onChange={setSort} options={SORTS.map(([k, l]) => [k, l])} />
                <FilterChips value={filter} onChange={setFilter} options={[['all', 'All companies'], ['profitable', 'Profitable'], ['lowdebt', 'Debt/Equity < 0.5']]} />
              </View>
              <Txt v="caption" color={C.text2}>Select 2–{MAX} companies to compare. {rows.length} shown.</Txt>
            </View>
          }
          renderItem={({ item }) => <CompanyRow c={item} sort={sortDef} picked={picked.includes(item.id)} onToggle={() => toggle(item.id)} disabled={!picked.includes(item.id) && picked.length >= MAX} />}
          ListEmptyComponent={<EmptyState icon="filter" title="No companies match" body="Try another sub-sector or filter." />}
        />
      )}

      {picked.length > 0 && (
        <View style={[st.bar, { paddingBottom: insets.bottom + S.md }]}>
          <View style={{ flex: 1 }}>
            <Txt v="bodyStrong">{picked.length} selected</Txt>
            <Pressable onPress={() => setPicked([])} hitSlop={8}><Txt v="caption" color={C.primary}>Clear</Txt></Pressable>
          </View>
          <View style={{ width: 170 }}>
            <Button title={picked.length < 2 ? 'Pick one more' : `Compare ${picked.length}`} icon="bar-chart-2" disabled={picked.length < 2} onPress={() => router.push(`/compare/companies?ids=${picked.join(',')}`)} />
          </View>
        </View>
      )}
    </View>
  );
}

function CompanyRow({ c, sort, picked, onToggle, disabled }: { c: CompanyCard; sort: (typeof SORTS)[number]; picked: boolean; onToggle: () => void; disabled: boolean }) {
  const m = c.metrics;
  const sortVal = m[sort[0]];
  const pending = c.dataStatus === 'pending' && !m.marketCap;
  return (
    <Pressable onPress={onToggle} disabled={disabled} style={[st.co, picked && st.coOn, disabled && { opacity: 0.5 }]} accessibilityRole="checkbox" accessibilityState={{ checked: picked, disabled }} accessibilityLabel={`${c.name}, ${c.exchange} ${c.ticker}`}>
      <View style={[st.check, picked && st.checkOn]}>{picked && <Feather name="check" size={14} color="#fff" />}</View>
      <Avatar name={c.name} size={38} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="bodyStrong" style={{ fontSize: 14 }} numberOfLines={1}>{c.name}</Txt>
        <Txt v="caption" color={C.text2} numberOfLines={1}>{c.exchange}: {c.ticker}{c.subSectorName ? ` · ${c.subSectorName}` : ''}</Txt>
        {pending ? (
          <Txt v="caption" color={C.text3}>Fetching financials…</Txt>
        ) : (
          <View style={st.mini}>
            <Mini k="Mkt cap" v={fmtMetric(m.marketCap?.value, 'cr', true)} />
            <Mini k="P/E" v={fmtMetric(m.pe?.value, 'x')} />
            <Mini k="ROE" v={fmtMetric(m.roe?.value, 'pct')} />
          </View>
        )}
      </View>
      {!pending && (
        <View style={{ alignItems: 'flex-end', minWidth: 74 }}>
          <Txt v="caption" color={C.text3}>{sort[1]}</Txt>
          <Txt v="num" style={{ fontSize: 14 }} color={sortVal && sortVal.value < 0 ? C.error : C.text}>{fmtMetric(sortVal?.value, sort[2], true)}</Txt>
          <Txt v="caption" color={C.text3} style={{ fontSize: 10 }}>{periodTag(sortVal)}</Txt>
        </View>
      )}
    </Pressable>
  );
}

function Mini({ k, v }: { k: string; v: string }) {
  return <Txt v="caption" color={C.text2}>{k} <Txt v="caption" color={C.text} style={{ fontFamily: FONT.semibold, fontVariant: ['tabular-nums'] }}>{v}</Txt></Txt>;
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  iconBox: { width: 44, height: 44, borderRadius: 12, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: S.sm, borderRadius: R.sm, backgroundColor: C.primarySoft },
  ipoRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.md, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, minHeight: 56 },
  co: { flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.md, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, minHeight: 76 },
  coOn: { borderColor: C.primary, backgroundColor: '#F7FAFF' },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: C.borderStrong, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: C.primary, borderColor: C.primary },
  mini: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingTop: S.md, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.border, ...shadow, shadowOffset: { width: 0, height: -4 } },
});
