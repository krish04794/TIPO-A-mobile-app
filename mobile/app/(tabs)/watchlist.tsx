import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useCatalogue } from '../../src/lib/api';
import { useWatchlist } from '../../src/lib/storage';
import { C, S } from '../../src/theme';
import { Screen } from '../../src/components/Screen';
import { Card, EmptyState, Txt } from '../../src/components/ui';
import { IpoRow } from '../../src/components/ipo';

export default function Watchlist() {
  const cat = useCatalogue();
  const w = useWatchlist();
  const router = useRouter();
  const items = (cat.data?.ipos ?? []).filter((i) => w.ids.includes(i.id));
  const missing = w.ids.length - items.length;

  return (
    <Screen title="Watchlist" subtitle="IPOs you've starred, saved on this device" refreshing={cat.refreshing} onRefresh={cat.refresh}>
      <View style={{ paddingHorizontal: S.lg }}>
        {items.length === 0 ? (
          <Card>
            <EmptyState icon="star" title="Nothing starred yet" body="Tap the ☆ on any IPO to follow its GMP and listing here." action="Browse IPOs" onAction={() => router.push('/explore')} />
          </Card>
        ) : (
          <Card padded={false} style={{ overflow: 'hidden' }}>
            {items.map((i, k) => (
              <View key={i.id} style={k > 0 && { borderTopWidth: 1, borderTopColor: C.border }}>
                <IpoRow ipo={i} right={i.status === 'listed' ? 'listing' : 'gmp'} />
              </View>
            ))}
          </Card>
        )}
        {missing > 0 && cat.data && (
          <Txt v="caption" color={C.text3} style={{ marginTop: S.sm }}>
            {missing} starred IPO{missing > 1 ? 's are' : ' is'} no longer in the live feed.
          </Txt>
        )}
      </View>
    </Screen>
  );
}
