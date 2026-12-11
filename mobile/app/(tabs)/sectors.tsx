import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePoll } from '../../src/lib/api';
import { sectorIcon, type SectorIpo, type SectorSummary } from '../../src/lib/sector';
import { fmtDate, relDay } from '../../src/lib/format';
import { C, FONT, R, S } from '../../src/theme';
import { Avatar, Button, Card, EmptyState, ErrorState, Segmented, Skeleton, StatusBadge, Tap, Txt } from '../../src/components/ui';

type Tab = 'ipo' | 'sectors';

export default function SectorAnalysis() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('ipo');
  const [q, setQ] = useState('');
  const ipos = usePoll<SectorIpo[]>('/api/sector-ipos', 5 * 60_000);
  const sectors = usePoll<SectorSummary[]>('/api/sectors', 10 * 60_000);
  const active = tab === 'ipo' ? ipos : sectors;

  const ipoRows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (ipos.data ?? []).filter((i) => !s || [i.name, i.companyName, i.sectorName, i.subSectorName, i.symbol, i.industry].some((x) => x?.toLowerCase().includes(s)));
  }, [ipos.data, q]);
  const sectorRows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (sectors.data ?? []).filter((x) => !s || x.name.toLowerCase().includes(s) || x.subSectors.some((ss) => ss.name.toLowerCase().includes(s)));
  }, [sectors.data, q]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + S.md, paddingHorizontal: S.lg, paddingBottom: S.md, gap: S.md }}>
        <View>
          <Txt v="display">Sector Analysis</Txt>
          <Txt v="small" color={C.text2}>Compare IPOs with listed peers using reported fundamentals</Txt>
        </View>
        <Segmented value={tab} onChange={(t) => { setTab(t); setQ(''); }} options={[['ipo', 'IPO Comparison'], ['sectors', 'Explore Sectors']]} />
        <View style={st.search}>
          <Feather name="search" size={18} color={C.text3} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={tab === 'ipo' ? 'Search IPO, sector or symbol' : 'Search sectors'}
            placeholderTextColor={C.text3}
            style={st.input}
            autoCorrect={false}
            accessibilityLabel={tab === 'ipo' ? 'Search IPOs' : 'Search sectors'}
          />
          {q ? <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear search"><Feather name="x-circle" size={18} color={C.text3} /></Pressable> : null}
        </View>
      </View>

      {active.loading && !active.data ? (
        <View style={{ paddingHorizontal: S.lg, gap: S.md }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={tab === 'ipo' ? 150 : 90} r={R.lg} />)}</View>
      ) : active.error && !active.data ? (
        <Card style={{ margin: S.lg }}><ErrorState message={active.error} onRetry={active.refresh} /></Card>
      ) : tab === 'ipo' ? (
        <FlatList
          key="ipo"
          data={ipoRows}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ paddingHorizontal: S.lg, paddingBottom: S.xxl * 2, gap: S.md }}
          refreshControl={<RefreshControl refreshing={ipos.refreshing} onRefresh={ipos.refresh} tintColor={C.primary} colors={[C.primary]} />}
          renderItem={({ item }) => <IpoSelectCard ipo={item} />}
          ListEmptyComponent={<EmptyState icon="search" title={q ? 'No IPOs match' : 'No upcoming IPOs right now'} body={q ? 'Try a company name, sector or symbol.' : undefined} />}
          keyboardShouldPersistTaps="handled"
        />
      ) : (
        <FlatList
          key="sectors"
          data={sectorRows.length % 2 ? [...sectorRows, null] : sectorRows}
          numColumns={2}
          keyExtractor={(s, i) => s?.id ?? `spacer-${i}`}
          columnWrapperStyle={{ gap: S.md }}
          contentContainerStyle={{ paddingHorizontal: S.lg, paddingBottom: S.xxl * 2, gap: S.md }}
          refreshControl={<RefreshControl refreshing={sectors.refreshing} onRefresh={sectors.refresh} tintColor={C.primary} colors={[C.primary]} />}
          renderItem={({ item }) => (item ? <SectorCard s={item} /> : <View style={{ flex: 1, flexBasis: 0 }} />)}
          ListEmptyComponent={<EmptyState icon="search" title="No sectors match" />}
          keyboardShouldPersistTaps="handled"
        />
      )}
    </View>
  );
}

function IpoSelectCard({ ipo }: { ipo: SectorIpo }) {
  const router = useRouter();
  const when = ipo.status === 'open' ? `Closes ${relDay(ipo.closeDate)}` : ipo.status === 'upcoming' ? `Opens ${relDay(ipo.openDate)}` : ipo.listingDate ? `Lists ${fmtDate(ipo.listingDate, false)}` : 'Listing TBA';
  const go = () => router.push(`/compare/ipo/${ipo.id}`);
  return (
    <Card style={{ gap: S.md }}>
      <View style={st.row}>
        <Avatar name={ipo.name} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="h3" numberOfLines={1}>{ipo.name}</Txt>
          {ipo.companyName && ipo.companyName !== ipo.name ? <Txt v="caption" color={C.text2} numberOfLines={1}>{ipo.companyName}</Txt> : null}
          <Txt v="caption" color={ipo.symbol ? C.text : C.text3} style={{ fontFamily: ipo.symbol ? FONT.semibold : FONT.medium }}>
            {ipo.symbol ? `${(ipo.exchange || 'NSE').split(',')[0].trim()}: ${ipo.symbol}` : 'Symbol Not Announced'}
          </Txt>
        </View>
        <StatusBadge status={ipo.status} />
      </View>

      <View style={st.chips}>
        {ipo.sectorName ? (
          <View style={[st.sectorChip]}>
            <Feather name="layers" size={12} color={C.primary} />
            <Txt v="caption" color={C.primary} numberOfLines={1}>{ipo.sectorName}{ipo.subSectorName ? ` › ${ipo.subSectorName}` : ''}</Txt>
          </View>
        ) : (
          <View style={[st.sectorChip, { backgroundColor: C.warnSoft }]}><Txt v="caption" color={C.warn}>Sector pending review</Txt></View>
        )}
        <View style={st.boardChip}><Txt v="caption" color={C.text2}>{ipo.board ?? '—'}</Txt></View>
      </View>

      <View style={st.facts}>
        <Fact k="Price band" v={ipo.priceBand ? `₹${ipo.priceBand}` : ipo.issuePrice ? `₹${ipo.issuePrice}` : 'TBA'} />
        <Fact k="Listing" v={ipo.listingDate ? fmtDate(ipo.listingDate, false) : 'TBA'} />
        <Fact k="Timing" v={when} />
      </View>

      <View style={[st.row, { justifyContent: 'space-between' }]}>
        <Txt v="caption" color={ipo.hasFinancials ? C.text2 : C.text3} style={{ flex: 1 }}>
          {ipo.hasFinancials ? 'RHP financials available' : 'Financials not yet available'}
        </Txt>
        <View style={{ width: 132 }}><Button small title="Compare" icon="bar-chart-2" onPress={go} disabled={!ipo.sectorId} /></View>
      </View>
    </Card>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Txt v="caption" color={C.text3}>{k}</Txt>
      <Txt v="num" style={{ fontSize: 13 }} numberOfLines={2}>{v}</Txt>
    </View>
  );
}

function SectorCard({ s }: { s: SectorSummary }) {
  const router = useRouter();
  return (
    <Tap role="link" onPress={() => router.push(`/sector/${s.id}`)} containerStyle={{ flex: 1, flexBasis: 0 }} style={{ flex: 1 }} accessibilityLabel={`${s.name}, ${s.companyCount} companies`}>
      <Card style={{ gap: S.sm, minHeight: 132, flex: 1 }}>
        <View style={st.iconBox}><Feather name={sectorIcon(s.icon)} size={18} color={C.primary} /></View>
        <Txt v="bodyStrong" numberOfLines={2} style={{ fontSize: 14, lineHeight: 19 }}>{s.name}</Txt>
        <Txt v="caption" color={C.text2}>{s.companyCount} listed{s.ipoCount ? ` · ${s.ipoCount} IPO${s.ipoCount > 1 ? 's' : ''}` : ''}</Txt>
      </Card>
    </Tap>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  search: { flexDirection: 'row', alignItems: 'center', gap: S.sm, height: 48, paddingHorizontal: S.lg, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  input: { flex: 1, fontFamily: FONT.regular, fontSize: 15, color: C.text, height: 46, outlineStyle: 'none' } as object,
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sectorChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: R.pill, backgroundColor: C.primarySoft, maxWidth: '100%' },
  boardChip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: R.pill, backgroundColor: '#F1F5F9' },
  facts: { flexDirection: 'row', gap: S.sm, paddingVertical: S.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.border },
  iconBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
