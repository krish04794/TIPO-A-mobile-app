import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import type { IpoSummary } from '../types';
import { C, FONT, R, S } from '../theme';
import { fmtCr, fmtDate, fmtDay, fmtPct, fmtPrice, fmtSigned, fmtX, relDay, todayIST } from '../lib/format';
import { Avatar, Card, StatusBadge, Tap, Txt, WatchStar, toneColor } from './ui';
import { Sparkline } from './charts';

const when = (i: IpoSummary) =>
  i.status === 'open' ? `Closes ${relDay(i.closeDate)}` : i.status === 'upcoming' ? `Opens ${relDay(i.openDate)}` : i.status === 'closed' ? `Lists ${relDay(i.listingDate)}` : `Listed ${fmtDate(i.listingDate, false)}`;

/** Feature card for open IPOs (horizontal carousel). */
export function IpoCard({ ipo, width = 290 }: { ipo: IpoSummary; width?: number }) {
  const router = useRouter();
  const perLot = ipo.issuePrice && ipo.lot ? ipo.issuePrice * ipo.lot : null;
  return (
    <Tap role="link" onPress={() => router.push(`/ipo/${ipo.id}`)} accessibilityLabel={`${ipo.name}, GMP ${fmtSigned(ipo.gmp)}`}>
      <Card style={{ width, gap: S.md }}>
        <View style={st.row}>
          <Avatar name={ipo.name} size={40} />
          <View style={{ flex: 1 }}>
            <Txt v="h3" numberOfLines={1}>{ipo.name}</Txt>
            <Txt v="caption" color={C.text2}>{ipo.board}</Txt>
          </View>
          <WatchStar id={ipo.id} />
        </View>
        <View style={[st.row, { alignItems: 'flex-end' }]}>
          <View style={{ flex: 1 }}>
            <Txt v="label" color={C.text3}>GMP</Txt>
            <Txt v="numLg" color={toneColor(ipo.gmp)}>{ipo.gmp != null ? fmtSigned(ipo.gmp) : 'No quote'}</Txt>
            <Txt v="caption" color={ipo.gmp != null ? toneColor(ipo.gmpPct) : C.text2}>
              {ipo.gmp != null ? `${fmtPct(ipo.gmpPct)} · est. ${fmtPrice((ipo.issuePrice ?? 0) + ipo.gmp)}` : 'Awaiting grey market'}
            </Txt>
          </View>
          {ipo.spark && ipo.spark.length > 1 && <Sparkline values={ipo.spark} />}
        </View>
        <View style={st.facts}>
          <Fact k="Price" v={fmtPrice(ipo.issuePrice)} />
          <Fact k="Per lot" v={fmtPrice(perLot)} />
          <Fact k="Subscribed" v={fmtX(ipo.subscription)} color={ipo.subscription != null && ipo.subscription >= 1 ? C.success : undefined} />
        </View>
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <StatusBadge status={ipo.status} />
          <View style={st.row}>
            <Feather name="clock" size={13} color={C.text2} />
            <Txt v="caption" color={C.text2}>{when(ipo)}</Txt>
          </View>
        </View>
      </Card>
    </Tap>
  );
}

function Fact({ k, v, color }: { k: string; v: string; color?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Txt v="caption" color={C.text3}>{k}</Txt>
      <Txt v="num" color={color} style={{ fontSize: 14 }}>{v}</Txt>
    </View>
  );
}

/** Compact list row used by Explore, Calendar, Watchlist, Home lists. */
export function IpoRow({ ipo, right = 'gmp', meta }: { ipo: IpoSummary; right?: 'gmp' | 'listing'; meta?: string }) {
  const router = useRouter();
  const listed = right === 'listing' && ipo.status === 'listed';
  return (
    <Tap role="link" onPress={() => router.push(`/ipo/${ipo.id}`)} style={st.rowItem} accessibilityLabel={ipo.name}>
      <Avatar name={ipo.name} size={42} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={[st.row, { gap: 6 }]}>
          <Txt v="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{ipo.name}</Txt>
          {ipo.sme && <View style={st.sme}><Txt v="caption" color={C.text2} style={{ fontSize: 10, lineHeight: 13 }}>SME</Txt></View>}
        </View>
        <View style={[st.row, { gap: 6 }]}>
          <StatusBadge status={ipo.status} />
          <Txt v="caption" color={C.text2} numberOfLines={1} style={{ flexShrink: 1 }}>{meta ?? when(ipo)}</Txt>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', minWidth: 76 }}>
        {listed ? (
          <>
            <Txt v="num" color={toneColor(ipo.listingGainPct)}>{fmtPct(ipo.listingGainPct)}</Txt>
            <Txt v="caption" color={C.text2}>GMP {fmtPct(ipo.gmpPct)}</Txt>
          </>
        ) : (
          <>
            <Txt v="num" color={toneColor(ipo.gmp)}>{ipo.gmp != null ? fmtSigned(ipo.gmp) : '—'}</Txt>
            <Txt v="caption" color={ipo.gmp != null ? toneColor(ipo.gmpPct) : C.text3}>{ipo.gmp != null ? fmtPct(ipo.gmpPct) : 'no GMP'}</Txt>
          </>
        )}
      </View>
      <Feather name="chevron-right" size={18} color={C.text3} />
    </Tap>
  );
}

export function StatTile({ label, value, sub, color, icon }: { label: string; value: string; sub?: string; color?: string; icon: keyof typeof Feather.glyphMap }) {
  return (
    <Card style={{ width: 150, gap: 6 }}>
      <View style={st.tileIcon}><Feather name={icon} size={15} color={C.primary} /></View>
      <Txt v="caption" color={C.text2}>{label}</Txt>
      <Txt v="numLg" color={color}>{value}</Txt>
      {sub && <Txt v="caption" color={C.text3} numberOfLines={1}>{sub}</Txt>}
    </Card>
  );
}

/** Shown in place of the price chart until the IPO lists. */
export function ListingCountdown({ ipo, expected }: { ipo: IpoSummary; expected: number | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const target = ipo.listingDate ? Date.parse(`${ipo.listingDate}T10:00:00+05:30`) : null;
  const left = target ? Math.max(0, target - now) : null;
  const parts = left != null ? [Math.floor(left / 864e5), Math.floor((left % 864e5) / 36e5), Math.floor((left % 36e5) / 6e4), Math.floor((left % 6e4) / 1e3)] : null;
  const issue = ipo.issuePrice ?? 0;
  const gain = expected != null && issue ? ((expected - issue) / issue) * 100 : null;
  const perLot = expected != null && ipo.lot ? (expected - issue) * ipo.lot : null;

  return (
    <View style={st.cd}>
      <Txt v="label" color={C.text3}>Not listed yet · chart starts at listing</Txt>
      {ipo.listingDate ? (
        <View style={{ alignItems: 'center' }}>
          <Txt v="caption" color={C.primary} style={{ fontFamily: FONT.semibold, letterSpacing: 1 }}>{fmtDay(ipo.listingDate).toUpperCase()}</Txt>
          <Txt v="display" style={{ fontSize: 34, lineHeight: 40 }}>{fmtDate(ipo.listingDate)}</Txt>
          <Txt v="caption" color={C.text2}>Listing day · {ipo.listingDate <= todayIST() ? 'today' : relDay(ipo.listingDate)}</Txt>
        </View>
      ) : <Txt v="h2">Listing date TBA</Txt>}
      {parts && left! > 0 && (
        <View style={[st.row, { gap: S.sm }]} accessibilityLabel={`${parts[0]} days ${parts[1]} hours to listing`}>
          {parts.map((p, i) => (
            <View key={i} style={st.cdBox}>
              <Txt v="numLg">{String(p).padStart(2, '0')}</Txt>
              <Txt v="caption" color={C.text3}>{['days', 'hrs', 'min', 'sec'][i]}</Txt>
            </View>
          ))}
        </View>
      )}
      <View style={st.cdStats}>
        <Fact k="GMP-implied" v={fmtPrice(expected)} />
        <Fact k="Implied gain" v={fmtPct(gain)} color={toneColor(gain)} />
        <Fact k="P&L / lot" v={fmtSigned(perLot)} color={toneColor(perLot)} />
      </View>
    </View>
  );
}

export const sizeLabel = fmtCr;

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  facts: { flexDirection: 'row', paddingVertical: S.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.border },
  rowItem: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md, paddingHorizontal: S.lg, minHeight: 68, backgroundColor: C.card },
  sme: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, borderWidth: 1, borderColor: C.border },
  tileIcon: { width: 28, height: 28, borderRadius: 8, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' },
  cd: { alignItems: 'center', gap: S.lg, paddingVertical: S.xxl, paddingHorizontal: S.lg },
  cdBox: { width: 62, alignItems: 'center', paddingVertical: S.sm, borderRadius: R.md, backgroundColor: C.bg, borderWidth: 1, borderColor: C.border },
  cdStats: { flexDirection: 'row', alignSelf: 'stretch', padding: S.md, borderRadius: R.md, backgroundColor: C.primarySoft, gap: S.sm },
});
