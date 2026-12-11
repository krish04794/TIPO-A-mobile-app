import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCatalogue } from '../../src/lib/api';
import type { IpoSummary, Status } from '../../src/types';
import { C, FONT, R, S } from '../../src/theme';
import { Card, EmptyState, ErrorState, FilterChips, Segmented, Skeleton, Txt } from '../../src/components/ui';
import { IpoRow } from '../../src/components/ipo';

type StatusF = 'all' | Status;
type Board = 'all' | 'main' | 'sme';
type Sort = 'date' | 'gmp' | 'gain';

export default function Explore() {
  const cat = useCatalogue();
  const params = useLocalSearchParams<{ status?: string; focus?: string }>();
  const insets = useSafeAreaInsets();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusF>('all');
  const [board, setBoard] = useState<Board>('all');
  const [sort, setSort] = useState<Sort>('date');

  useEffect(() => {
    if (params.status && ['open', 'upcoming', 'closed', 'listed'].includes(params.status)) setStatus(params.status as Status);
    if (params.focus) setTimeout(() => input.current?.focus(), 150);
  }, [params.status, params.focus]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const rank = { open: 0, upcoming: 1, closed: 2, listed: 3 };
    return (cat.data?.ipos ?? [])
      .filter((i) => status === 'all' || i.status === status)
      .filter((i) => board === 'all' || (board === 'sme') === i.sme)
      .filter((i) => !s || i.name.toLowerCase().includes(s) || i.symbol?.toLowerCase().includes(s))
      .sort((a: IpoSummary, b: IpoSummary) => {
        if (sort === 'gmp') return (b.gmpPct ?? -1e9) - (a.gmpPct ?? -1e9);
        if (sort === 'gain') return (b.listingGainPct ?? -1e9) - (a.listingGainPct ?? -1e9);
        return rank[a.status] - rank[b.status] || (a.status === 'listed' ? (b.listingDate ?? '').localeCompare(a.listingDate ?? '') : (a.listingDate ?? '').localeCompare(b.listingDate ?? ''));
      });
  }, [cat.data, q, status, board, sort]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: 0 };
    for (const i of cat.data?.ipos ?? []) { c.all++; c[i.status] = (c[i.status] ?? 0) + 1; }
    return c;
  }, [cat.data]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + S.md, paddingHorizontal: S.lg, gap: S.md, paddingBottom: S.md, backgroundColor: C.bg }}>
        <Txt v="display">IPOs</Txt>
        <View style={st.search}>
          <Feather name="search" size={18} color={C.text3} />
          <TextInput
            ref={input}
            value={q}
            onChangeText={setQ}
            placeholder="Search company or symbol"
            placeholderTextColor={C.text3}
            style={st.input}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Search IPOs"
          />
          {q.length > 0 && (
            <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear search"><Feather name="x-circle" size={18} color={C.text3} /></Pressable>
          )}
        </View>
        <FilterChips
          value={status}
          onChange={setStatus}
          options={[['all', `All ${counts.all ?? 0}`], ['open', `Open ${counts.open ?? 0}`], ['upcoming', `Upcoming ${counts.upcoming ?? 0}`], ['closed', `Closed ${counts.closed ?? 0}`], ['listed', `Listed ${counts.listed ?? 0}`]]}
        />
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Segmented style={{ flex: 1.3 }} value={board} onChange={setBoard} options={[['all', 'All'], ['main', 'Mainboard'], ['sme', 'SME']]} />
          <Segmented style={{ flex: 1 }} value={sort} onChange={setSort} options={[['date', 'Date'], ['gmp', 'GMP'], ['gain', 'Gain']]} />
        </View>
      </View>

      {cat.loading && !cat.data ? (
        <View style={{ padding: S.lg, gap: S.sm }}>{Array.from({ length: 7 }, (_, i) => <Skeleton key={i} h={68} r={R.md} />)}</View>
      ) : cat.error && !cat.data ? (
        <Card style={{ margin: S.lg }}><ErrorState message={cat.error} onRetry={cat.refresh} /></Card>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(i) => String(i.id)}
          renderItem={({ item }) => <IpoRow ipo={item} right={item.status === 'listed' ? 'listing' : 'gmp'} />}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: C.border, marginLeft: 70 }} />}
          contentContainerStyle={{ paddingBottom: S.xxl * 2, backgroundColor: rows.length ? C.card : undefined, borderTopWidth: 1, borderTopColor: C.border }}
          refreshControl={<RefreshControl refreshing={cat.refreshing} onRefresh={cat.refresh} tintColor={C.primary} colors={[C.primary]} />}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<EmptyState icon="search" title="No IPOs match" body="Try a different name, or clear the filters." action="Clear filters" onAction={() => { setQ(''); setStatus('all'); setBoard('all'); }} />}
          initialNumToRender={14}
        />
      )}
    </View>
  );
}

const st = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: S.sm, height: 48, paddingHorizontal: S.lg, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  input: { flex: 1, fontFamily: FONT.regular, fontSize: 15, color: C.text, height: 46, outlineStyle: 'none' } as object,
});
