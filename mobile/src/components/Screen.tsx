import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, S } from '../theme';
import { Txt } from './ui';

/** Tab-screen scaffold: safe-area top, large title, pull-to-refresh. */
export function Screen({ title, subtitle, right, children, refreshing, onRefresh, scroll = true }: {
  title: string; subtitle?: ReactNode; right?: ReactNode; children: ReactNode; refreshing?: boolean; onRefresh?: () => void; scroll?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const header = (
    <View style={{ paddingTop: insets.top + S.md, paddingHorizontal: S.lg, paddingBottom: S.md, flexDirection: 'row', alignItems: 'flex-start', gap: S.md }}>
      <View style={{ flex: 1 }}>
        <Txt v="display">{title}</Txt>
        {subtitle ? <View style={{ marginTop: 2 }}>{typeof subtitle === 'string' ? <Txt v="small" color={C.text2}>{subtitle}</Txt> : subtitle}</View> : null}
      </View>
      {right}
    </View>
  );
  if (!scroll) return <View style={{ flex: 1, backgroundColor: C.bg }}>{header}{children}</View>;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingBottom: S.xxl * 2 }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={C.primary} colors={[C.primary]} /> : undefined}
    >
      {header}
      {children}
    </ScrollView>
  );
}
