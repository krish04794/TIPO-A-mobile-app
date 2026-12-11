import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CatalogueProvider } from '../src/lib/api';
import { WatchlistProvider } from '../src/lib/storage';
import { C, FONT } from '../src/theme';

export default function RootLayout() {
  const [loaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: C.bg }} />;

  return (
    <SafeAreaProvider>
      <CatalogueProvider>
        <WatchlistProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              contentStyle: { backgroundColor: C.bg },
              headerStyle: { backgroundColor: C.card },
              headerShadowVisible: false,
              headerTintColor: C.text,
              headerTitleStyle: { fontFamily: FONT.semibold, fontSize: 17 },
              headerBackButtonDisplayMode: 'minimal',
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="ipo/[id]" options={{ title: '' }} />
            <Stack.Screen name="about" options={{ title: 'Methodology' }} />
            <Stack.Screen name="sector/[id]" options={{ title: 'Sector' }} />
            <Stack.Screen name="compare/ipo/[id]" options={{ title: 'IPO vs sector peers' }} />
            <Stack.Screen name="compare/companies" options={{ title: 'Compare companies' }} />
          </Stack>
        </WatchlistProvider>
      </CatalogueProvider>
    </SafeAreaProvider>
  );
}
