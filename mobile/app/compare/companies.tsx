import { useMemo } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { usePoll } from '../../src/lib/api';
import type { CompanyCard } from '../../src/lib/sector';
import { C, R, S } from '../../src/theme';
import { Card, ErrorState, Skeleton, Txt } from '../../src/components/ui';
import { ComparisonView, type Entity } from '../../src/components/compare';

export default function CompareCompaniesScreen() {
  const { ids = '' } = useLocalSearchParams<{ ids: string }>();
  const router = useRouter();
  const list = ids.split(',').filter(Boolean);
  const q = usePoll<{ companies: CompanyCard[] }>(list.length ? `/api/companies/compare?ids=${list.join(',')}` : null, 10 * 60_000, { keepPrevious: true });
  const cos = q.data?.companies ?? [];

  const entities: Entity[] = useMemo(() => cos.map((c) => ({ id: c.id, name: c.name, short: c.ticker, kind: 'company', metrics: c.metrics })), [cos]);
  const remove = (id: string) => router.setParams({ ids: list.filter((x) => x !== id).join(',') });
  const sameSector = new Set(cos.map((c) => c.sectorId)).size <= 1;

  return (
    <>
      <Stack.Screen options={{ title: 'Compare companies' }} />
      {q.loading && !q.data ? (
        <View style={{ padding: S.lg, gap: S.md }}><Skeleton h={90} r={R.lg} /><Skeleton h={300} r={R.lg} /></View>
      ) : !q.data ? (
        <Card style={{ margin: S.lg }}><ErrorState message={q.error ?? 'Nothing to compare'} onRetry={q.refresh} /></Card>
      ) : (
        <ScrollView
          style={{ flex: 1, backgroundColor: C.bg }}
          contentContainerStyle={{ padding: S.lg, gap: S.lg, paddingBottom: S.xxl * 2 }}
          refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={C.primary} colors={[C.primary]} />}
        >
          <Card style={{ gap: S.sm }}>
            <Txt v="h3">{cos.length} companies</Txt>
            {cos.map((c) => (
              <View key={c.id} style={st.row}>
                <View style={{ flex: 1 }}>
                  <Txt v="bodyStrong" style={{ fontSize: 14 }} numberOfLines={1}>{c.name}</Txt>
                  <Txt v="caption" color={C.text2}>{c.exchange}: {c.ticker} · {c.subSectorName ?? c.sectorName}{c.statement ? ` · ${c.statement}` : ''}</Txt>
                </View>
                {cos.length > 2 && (
                  <Pressable onPress={() => remove(c.id)} style={st.x} hitSlop={6} accessibilityLabel={`Remove ${c.name}`}>
                    <Feather name="x" size={16} color={C.text2} />
                  </Pressable>
                )}
              </View>
            ))}
            {!sameSector && <Txt v="caption" color={C.warn}>These companies are in different sectors, so some ratios may not be directly comparable.</Txt>}
            {cos.some((c) => c.isBank) && <Txt v="caption" color={C.text2}>Banks don't report operating margin, and debt-to-equity isn't meaningful for them. Those show as N/A.</Txt>}
          </Card>
          <ComparisonView entities={entities} />
        </ScrollView>
      )}
    </>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 44, borderTopWidth: 1, borderTopColor: C.border },
  x: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5F9' },
});
