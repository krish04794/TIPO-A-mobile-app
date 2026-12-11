import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useCatalogue } from '../../src/lib/api';
import { addDays, fmtDate, fmtDay, fmtPct, relTime, todayIST } from '../../src/lib/format';
import { C, R, S } from '../../src/theme';
import { Screen } from '../../src/components/Screen';
import { Card, EmptyState, ErrorState, FadeIn, LiveDot, SectionHeader, Skeleton, Txt, toneColor } from '../../src/components/ui';
import { IpoCard, IpoRow, StatTile } from '../../src/components/ipo';

export default function Home() {
  const cat = useCatalogue();
  const router = useRouter();
  const ipos = cat.data?.ipos ?? [];
  const today = todayIST();

  const open = useMemo(() => ipos.filter((i) => i.status === 'open').sort((a, b) => Number(a.sme) - Number(b.sme) || (b.gmpPct ?? -1e9) - (a.gmpPct ?? -1e9)), [ipos]);
  const soon = useMemo(() => ipos.filter((i) => i.status === 'closed' || i.status === 'upcoming').sort((a, b) => (a.listingDate ?? '').localeCompare(b.listingDate ?? '')), [ipos]);
  const listed = useMemo(() => ipos.filter((i) => i.status === 'listed').sort((a, b) => (b.listingDate ?? '').localeCompare(a.listingDate ?? '')), [ipos]);

  const kpi = useMemo(() => {
    const active = ipos.filter((i) => i.status !== 'listed');
    const main = active.filter((i) => !i.sme && i.gmpPct != null);
    const recent = listed.filter((i) => i.gmpPct != null && i.listingGainPct != null).slice(0, 40);
    const dir = (v: number) => (v > 2 ? 1 : v < -2 ? -1 : 0);
    return {
      avgGmp: main.length ? main.reduce((s, i) => s + i.gmpPct!, 0) / main.length : null,
      hit: recent.length ? (recent.filter((i) => dir(i.gmpPct!) === dir(i.listingGainPct!)).length / recent.length) * 100 : null,
      avgGain: recent.length ? recent.reduce((s, i) => s + i.listingGainPct!, 0) / recent.length : null,
      week: active.filter((i) => i.listingDate && i.listingDate >= today && i.listingDate <= addDays(today, 7)).length,
      n: recent.length,
    };
  }, [ipos, listed, today]);

  const subtitle = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <LiveDot ok={!cat.error && !cat.data?.stale} />
      <Txt v="small" color={C.text2}>
        {fmtDay(today)}, {fmtDate(today, false)} · {cat.data ? `updated ${relTime(Date.parse(cat.data.fetchedAt))}` : 'connecting…'}
      </Txt>
    </View>
  );

  return (
    <Screen
      title="IPO Market"
      subtitle={subtitle}
      refreshing={cat.refreshing}
      onRefresh={cat.refresh}
      right={
        <Pressable onPress={() => router.push('/about')} style={st.iconBtn} accessibilityLabel="Methodology and data sources">
          <Feather name="info" size={20} color={C.text2} />
        </Pressable>
      }
    >
      <View style={{ paddingHorizontal: S.lg }}>
        <Pressable onPress={() => router.push('/explore?focus=1')} style={st.search} accessibilityRole="search" accessibilityLabel="Search IPOs">
          <Feather name="search" size={18} color={C.text3} />
          <Txt v="body" color={C.text3}>Search IPOs or symbols</Txt>
        </Pressable>
      </View>

      {cat.loading && !cat.data ? (
        <HomeSkeleton />
      ) : cat.error && !cat.data ? (
        <Card style={{ margin: S.lg }}><ErrorState message={cat.error} onRetry={cat.refresh} /></Card>
      ) : (
        <FadeIn>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.hscroll}>
            <StatTile icon="activity" label="Open now" value={String(open.length)} sub={`${soon.length} upcoming`} />
            <StatTile icon="trending-up" label="Avg mainboard GMP" value={fmtPct(kpi.avgGmp)} color={toneColor(kpi.avgGmp)} sub="active issues" />
            <StatTile icon="calendar" label="Listing this week" value={String(kpi.week)} sub="next 7 days" />
            <StatTile icon="target" label="GMP hit-rate" value={kpi.hit != null ? `${kpi.hit.toFixed(0)}%` : '—'} sub={`last ${kpi.n} listings`} />
            <StatTile icon="bar-chart-2" label="Avg listing gain" value={fmtPct(kpi.avgGain)} color={toneColor(kpi.avgGain)} sub={`last ${kpi.n} listings`} />
          </ScrollView>

          <View style={st.section}>
            <View style={{ paddingHorizontal: S.lg }}>
              <SectionHeader title="Open for bidding" count={open.length} action="See all" onAction={() => router.push('/explore?status=open')} />
            </View>
            {open.length === 0 ? (
              <Card style={{ marginHorizontal: S.lg }}><EmptyState icon="moon" title="No IPO is open right now" body="Upcoming issues are listed below and in the calendar." /></Card>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.hscroll} snapToInterval={290 + S.md} decelerationRate="fast">
                {open.map((i) => <IpoCard key={i.id} ipo={i} />)}
              </ScrollView>
            )}
          </View>

          <View style={[st.section, { paddingHorizontal: S.lg }]}>
            <SectionHeader title="Listing soon" count={soon.length} action="Calendar" onAction={() => router.push('/calendar')} />
            <Card padded={false} style={{ overflow: 'hidden' }}>
              {soon.slice(0, 5).map((i, k) => (
                <View key={i.id} style={k > 0 && st.divider}><IpoRow ipo={i} /></View>
              ))}
              {soon.length === 0 && <EmptyState icon="calendar" title="Nothing scheduled" />}
            </Card>
          </View>

          <View style={[st.section, { paddingHorizontal: S.lg }]}>
            <SectionHeader title="Recently listed" action="All" onAction={() => router.push('/explore?status=listed')} />
            <Card padded={false} style={{ overflow: 'hidden' }}>
              {listed.slice(0, 5).map((i, k) => (
                <View key={i.id} style={k > 0 && st.divider}><IpoRow ipo={i} right="listing" /></View>
              ))}
            </Card>
            <Txt v="caption" color={C.text3} style={{ marginTop: S.sm }}>Listing gain = listing-day open vs issue price. GMP is unofficial.</Txt>
          </View>
        </FadeIn>
      )}
    </Screen>
  );
}

function HomeSkeleton() {
  return (
    <View style={{ padding: S.lg, gap: S.lg }}>
      <View style={{ flexDirection: 'row', gap: S.md }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={118} w={150} r={R.lg} />)}</View>
      <Skeleton h={22} w={180} />
      <Skeleton h={230} r={R.lg} />
      <Skeleton h={22} w={140} />
      {[0, 1, 2].map((i) => <Skeleton key={i} h={64} r={R.md} />)}
    </View>
  );
}

const st = StyleSheet.create({
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: S.sm, height: 48, paddingHorizontal: S.lg, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  hscroll: { paddingHorizontal: S.lg, paddingVertical: S.lg, gap: S.md },
  section: { marginTop: S.sm, marginBottom: S.lg },
  divider: { borderTopWidth: 1, borderTopColor: C.border },
});
