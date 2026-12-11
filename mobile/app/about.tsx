import { ScrollView, View } from 'react-native';
import { API_BASE } from '../src/lib/api';
import { C, S } from '../src/theme';
import { Card, Txt } from '../src/components/ui';

const SECTIONS: [string, string][] = [
  ['Live grey-market premium', 'GMP is an unofficial over-the-counter quote. The Tipo server reads investorgain.com\'s public live GMP report and each IPO\'s page, which carries every quote with its time (usually every 30–60 minutes). It refreshes every 10 minutes and keeps every quote it has seen. Times are IST.'],
  ['Listing prices', 'Post-listing candles come from Yahoo Finance (SYMBOL.NS for mainboard, SYMBOL-SM.NS for NSE SME, CODE.BO for BSE). 15-minute candles cover about the last 60 days; daily covers the full history. Until an IPO lists, its chart shows the listing date with a countdown to the 10:00 IST listing session.'],
  ['Support & resistance', 'Auto levels come from pivot highs and lows clustered by price; the six with the most touches are shown. Levels below the latest value are support (S), above are resistance (R). Tap "Add a level" then the chart to place your own; they are saved on this device.'],
  ['Accuracy figures', 'Hit-rate counts how often the final GMP called the listing direction (gain, flat within ±2%, or loss) over the last 40 listings. Listing gain is the listing-day open versus the issue price.'],
];

export default function About() {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.lg, gap: S.md, paddingBottom: 48 }}>
      {SECTIONS.map(([h, b]) => (
        <Card key={h} style={{ gap: S.sm }}>
          <Txt v="h3">{h}</Txt>
          <Txt v="body" color={C.text2}>{b}</Txt>
        </Card>
      ))}
      <View style={{ paddingHorizontal: S.xs, gap: 4 }}>
        <Txt v="caption" color={C.text3}>Connected to {API_BASE}</Txt>
        <Txt v="caption" color={C.text3}>For research and education only. Not investment advice.</Txt>
      </View>
    </ScrollView>
  );
}
