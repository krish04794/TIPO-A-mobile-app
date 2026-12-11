import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { C, FONT } from '../../src/theme';
import { useCatalogue } from '../../src/lib/api';
import { useWatchlist } from '../../src/lib/storage';

export default function TabLayout() {
  const cat = useCatalogue();
  const watch = useWatchlist();
  const open = cat.data?.ipos.filter((i) => i.status === 'open').length ?? 0;
  const icon = (name: keyof typeof Feather.glyphMap) => ({ color, size }: { color: ColorValue; size: number }) => <Feather name={name} color={color as string} size={size - 2} />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.primary,
        tabBarInactiveTintColor: C.text3,
        tabBarLabelStyle: { fontFamily: FONT.medium, fontSize: 11 },
        tabBarStyle: { backgroundColor: C.card, borderTopColor: C.border, height: 64, paddingTop: 6, paddingBottom: 8 },
        sceneStyle: { backgroundColor: C.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="explore" options={{ title: 'IPOs', tabBarIcon: icon('grid'), tabBarBadge: open || undefined, tabBarBadgeStyle: { backgroundColor: C.success, fontSize: 10 } }} />
      <Tabs.Screen name="sectors" options={{ title: 'Sectors', tabBarIcon: icon('pie-chart') }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar', tabBarIcon: icon('calendar') }} />
      <Tabs.Screen name="watchlist" options={{ title: 'Watchlist', tabBarIcon: icon('star'), tabBarBadge: watch.ids.length || undefined, tabBarBadgeStyle: { backgroundColor: C.primary, fontSize: 10 } }} />
    </Tabs>
  );
}
