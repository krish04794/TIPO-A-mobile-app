import { useMemo } from 'react';
import { RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCatalogue } from '../../src/lib/api';
import { fmtDate, fmtDay, fmtPrice, relDay } from '../../src/lib/format';
import type { IpoSummary } from '../../src/types';
import { C, R, S } from '../../src/theme';
import { Card, EmptyState, ErrorState, Skeleton, Txt } from '../../src/components/ui';
import { IpoRow } from '../../src/components/ipo';

export default function Calendar() {
  const cat = useCatalogue();
  const insets = useSafeAreaInsets();

  const sections = useMemo(() => {
    const groups = new Map<string, IpoSummary[]>();
    for (const i of cat.data?.ipos ?? []) {
      if (i.status === 'listed') continue;
      const k = i.listingDate ?? 'TBA';
      groups.set(k, [...(groups.get(k) ?? []), i]);
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, data]) => ({ date, data }));
  }, [cat.data]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + S.md, paddingHorizontal: S.lg, paddingBottom: S.md }}>
        <Txt v="display">Calendar</Txt>
        <Txt v="small" color={C.text2}>Open and upcoming IPOs, grouped by listing date</Txt>
      </View>
      {cat.loading && !cat.data ? (
        <View style={{ padding: S.lg, gap: S.sm }}>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={68} r={R.md} />)}</View>
      ) : cat.error && !cat.data ? (
        <Card style={{ margin: S.lg }}><ErrorState message={cat.error} onRetry={cat.refresh} /></Card>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(i) => String(i.id)}
          stickySectionHeadersEnabled
          refreshControl={<RefreshControl refreshing={cat.refreshing} onRefresh={cat.refresh} tintColor={C.primary} colors={[C.primary]} />}
          contentContainerStyle={{ paddingBottom: S.xxl * 2 }}
          renderSectionHeader={({ section }) => (
            <View style={st.head}>
              <View style={st.dateBox}>
                {section.date === 'TBA' ? <Txt v="h3">TBA</Txt> : (
                  <>
                    <Txt v="caption" color={C.primary}>{fmtDay(section.date).toUpperCase()}</Txt>
                    <Txt v="h2" style={{ lineHeight: 22 }}>{+section.date.slice(8, 10)}</Txt>
                  </>
                )}
              </View>
              <View>
                <Txt v="h3">{section.date === 'TBA' ? 'Listing date to be announced' : fmtDate(section.date)}</Txt>
                <Txt v="caption" color={C.text2}>{section.date === 'TBA' ? '' : `Lists ${relDay(section.date)} · `}{section.data.length} IPO{section.data.length > 1 ? 's' : ''}</Txt>
              </View>
            </View>
          )}
          renderItem={({ item, index, section }) => (
            <View style={[st.item, index === 0 && st.first, index === section.data.length - 1 && st.last]}>
              {index > 0 && <View style={{ height: 1, backgroundColor: C.border, marginLeft: 70 }} />}
              <IpoRow ipo={item} meta={`${fmtPrice(item.issuePrice)}${item.lot ? ` · lot ${item.lot}` : ''}`} />
            </View>
          )}
          ListEmptyComponent={<EmptyState icon="calendar" title="Nothing scheduled" body="No open or upcoming IPOs right now." />}
        />
      )}
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingTop: S.lg, paddingBottom: S.sm, backgroundColor: C.bg },
  dateBox: { width: 48, height: 52, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  item: { marginHorizontal: S.lg, backgroundColor: C.card, borderLeftWidth: 1, borderRightWidth: 1, borderColor: C.border, overflow: 'hidden' },
  first: { borderTopWidth: 1, borderTopLeftRadius: R.lg, borderTopRightRadius: R.lg },
  last: { borderBottomWidth: 1, borderBottomLeftRadius: R.lg, borderBottomRightRadius: R.lg },
});
