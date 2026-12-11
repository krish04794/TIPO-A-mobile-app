import { useMemo, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import type { CandleResponse, IpoDetail, Level } from '../../src/types';
import { usePoll } from '../../src/lib/api';
import { useManualLevels } from '../../src/lib/storage';
import { detectLevels, round } from '../../src/lib/levels';
import { ticksToDaily, toWeekly } from '../../src/lib/market';
import { daysBetween, fmtCr, fmtDate, fmtDateTime, fmtNum, fmtPct, fmtPrice, fmtSigned, fmtX, isoToSec, relDay, relTime, secToIso, todayIST } from '../../src/lib/format';
import { C, FONT, R, S } from '../../src/theme';
import { Avatar, Button, Card, Chip, EmptyState, ErrorState, FadeIn, FilterChips, LiveDot, Segmented, Skeleton, StatusBadge, Txt, WatchStar, toneColor } from '../../src/components/ui';
import { CandleChart, LineChart, TT, type RefLine } from '../../src/components/charts';
import { ListingCountdown } from '../../src/components/ipo';

export default function IpoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = usePoll<IpoDetail>(`/api/ipos/${id}`, 120_000);
  const ipo = q.data;

  return (
    <>
      <Stack.Screen options={{ title: ipo?.name ?? '', headerRight: () => (ipo ? <WatchStar id={ipo.id} size={22} /> : null) }} />
      {q.loading && !ipo ? (
        <View style={{ padding: S.lg, gap: S.lg }}>
          <Skeleton h={170} r={R.lg} />
          <Skeleton h={380} r={R.lg} />
          <Skeleton h={140} r={R.lg} />
        </View>
      ) : !ipo ? (
        <Card style={{ margin: S.lg }}><ErrorState message={q.error ?? 'Not found'} onRetry={q.refresh} /></Card>
      ) : (
        <ScrollView
          style={{ flex: 1, backgroundColor: C.bg }}
          contentContainerStyle={{ padding: S.lg, gap: S.lg, paddingBottom: S.xxl * 2 }}
          refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={C.primary} colors={[C.primary]} />}
        >
          <Detail ipo={ipo} receivedAt={q.receivedAt} />
        </ScrollView>
      )}
    </>
  );
}

function Detail({ ipo, receivedAt }: { ipo: IpoDetail; receivedAt: number | null }) {
  const [tab, setTab] = useState<'gmp' | 'listing'>(ipo.status === 'listed' ? 'listing' : 'gmp');
  const issue = ipo.issuePrice ?? ipo.priceHigh ?? 0;
  const last = ipo.ticks[ipo.ticks.length - 1];
  const gmp = ipo.gmp ?? last?.gmp ?? null;
  const gmpPct = gmp != null && issue ? (gmp / issue) * 100 : null;
  const expected = gmp != null ? issue + gmp : null;
  const listed = ipo.status === 'listed';
  const gain = ipo.listingGainPct ?? null;
  const today = todayIST();

  return (
    <>
      {/* Hero */}
      <FadeIn>
        <Card style={{ gap: S.lg }}>
          <View style={st.row}>
            <Avatar name={ipo.name} size={52} />
            <View style={{ flex: 1, gap: 6 }}>
              <Txt v="h2" numberOfLines={2}>{ipo.name}</Txt>
              <View style={st.chips}>
                <StatusBadge status={ipo.status} />
                <Chip label={ipo.board} />
                {ipo.symbol ? <Chip label={ipo.symbol} /> : null}
                {ipo.sector ? <Chip label={ipo.sector} /> : null}
              </View>
            </View>
          </View>
          <View style={[st.row, { alignItems: 'flex-end' }]}>
            <View style={{ flex: 1 }}>
              <Txt v="label" color={C.text3}>{listed ? 'Final GMP' : 'Live GMP'}</Txt>
              <Txt v="numXl" color={toneColor(gmp)}>{gmp != null ? fmtSigned(gmp) : '—'}</Txt>
              <Txt v="small" color={toneColor(gmpPct)} style={{ fontFamily: FONT.semibold }}>{fmtPct(gmpPct)} over upper band</Txt>
            </View>
            <View style={st.estBox}>
              <Txt v="caption" color={C.text2}>{listed ? 'GMP-implied' : 'Est. listing'}</Txt>
              <Txt v="num">{fmtPrice(expected)}</Txt>
              <Txt v="caption" color={C.text2} style={{ marginTop: 6 }}>P&amp;L per lot</Txt>
              <Txt v="num" color={toneColor(gmp)}>{gmp != null && ipo.lot ? fmtSigned(gmp * ipo.lot) : '—'}</Txt>
            </View>
          </View>
          <View style={[st.row, { gap: 6 }]}>
            <LiveDot ok={!listed && !ipo.stale} />
            <Txt v="caption" color={C.text2} style={{ flex: 1 }}>
              {last ? `Last quote ${fmtDateTime(last.t)} IST` : 'No grey-market quotes yet'} · synced {relTime(receivedAt)}
            </Txt>
          </View>
        </Card>
      </FadeIn>

      {listed && (
        <View style={st.grid}>
          <Metric k="Listing price" v={fmtPrice(ipo.listingPrice)} sub={fmtPct(gain)} tone={gain} />
          <Metric k="GMP miss" v={gain != null && gmpPct != null ? `${gain - gmpPct > 0 ? '+' : ''}${(gain - gmpPct).toFixed(1)} pts` : '—'} sub={gain != null && gmpPct != null ? (Math.abs(gain - gmpPct) < 3 ? 'GMP on target' : gain > gmpPct ? 'above GMP' : 'below GMP') : ''} tone={gain != null && gmpPct != null ? gain - gmpPct : null} />
          <Metric k="Day-1 close" v={fmtPrice(ipo.listingDayClose)} sub={ipo.listingDayClose && issue ? fmtPct(((ipo.listingDayClose - issue) / issue) * 100) : ''} tone={ipo.listingDayClose ? ipo.listingDayClose - issue : null} />
          <Metric k="Days listed" v={ipo.listingDate ? String(daysBetween(ipo.listingDate, today)) : '—'} />
        </View>
      )}

      {/* Charts */}
      <Card padded={false}>
        <View style={{ padding: S.lg, paddingBottom: S.md }}>
          <Segmented value={tab} onChange={setTab} options={[['gmp', 'GMP (pre-listing)'], ['listing', 'Listing price']]} />
        </View>
        {tab === 'gmp' ? <GmpSection ipo={ipo} issue={issue} /> : <ListingSection ipo={ipo} issue={issue} expected={expected} />}
      </Card>

      {/* Key facts */}
      <Card style={{ gap: S.md }}>
        <Txt v="h3">Issue details</Txt>
        <View style={st.grid2}>
          <KV k="Price band" v={ipo.priceBand ? `₹${ipo.priceBand}` : fmtPrice(issue)} />
          <KV k="Lot size" v={ipo.lot ? `${ipo.lot} shares` : '—'} />
          <KV k="Min. investment" v={fmtPrice(issue && ipo.lot ? issue * ipo.lot : null)} />
          <KV k="Issue size" v={fmtCr(ipo.sizeCr)} />
          <KV k="Subscribed" v={fmtX(ipo.subscription)} color={ipo.subscription != null && ipo.subscription >= 1 ? C.success : undefined} />
          <KV k="Listing at" v={ipo.listingAt ?? ipo.board} />
          <KV k="P/E" v={ipo.peRatio != null ? ipo.peRatio.toFixed(1) : '—'} />
          <KV k="Market cap" v={fmtCr(ipo.marketCapCr)} />
          <KV k="Promoters" v={ipo.promoterPre != null ? `${ipo.promoterPre}% → ${ipo.promoterPost ?? '—'}%` : '—'} />
          <KV k="Anchor" v={ipo.anchor == null ? '—' : ipo.anchor ? 'Yes' : 'No'} />
        </View>
      </Card>

      <Timeline ipo={ipo} />
      <QuoteLog ipo={ipo} issue={issue} />

      <Pressable onPress={() => Linking.openURL(ipo.sourceUrl)} style={[st.row, { justifyContent: 'center', minHeight: 44 }]} accessibilityRole="link">
        <Txt v="caption" color={C.text2}>GMP source: investorgain.com</Txt>
        <Feather name="external-link" size={13} color={C.text2} />
      </Pressable>
      <Txt v="caption" color={C.text3} style={{ textAlign: 'center' }}>Grey-market premiums are unofficial. Not investment advice.</Txt>
    </>
  );
}

/* ---------------- GMP chart section ---------------- */

function GmpSection({ ipo, issue }: { ipo: IpoDetail; issue: number }) {
  const [range, setRange] = useState<'ALL' | 'SUB' | '7D' | '3D'>('ALL');
  const [view, setView] = useState<'line' | 'daily'>('line');
  const [unit, setUnit] = useState<'abs' | 'pct'>('abs');
  const [showAuto, setShowAuto] = useState(true);
  const [picking, setPicking] = useState(false);
  const [manual, setManual] = useManualLevels(`${ipo.id}.gmp`);
  const to = (v: number) => (unit === 'pct' ? (v / issue) * 100 : v);
  const from = (v: number) => (unit === 'pct' ? (v / 100) * issue : v);

  const ticks = useMemo(() => {
    const all = ipo.ticks;
    if (!all.length || range === 'ALL') return all;
    if (range === 'SUB') {
      const a = ipo.openDate ? isoToSec(ipo.openDate) : 0;
      const b = ipo.closeDate ? isoToSec(ipo.closeDate) + 86399 : Infinity;
      return all.filter((t) => t.t >= a && t.t <= b);
    }
    const end = all[all.length - 1].t;
    return all.filter((t) => t.t > end - (range === '7D' ? 7 : 3) * 86400);
  }, [ipo.ticks, range, ipo.openDate, ipo.closeDate]);
  const daily = useMemo(() => ticksToDaily(ticks), [ticks]);

  const auto = useMemo(
    () => (view === 'daily' ? detectLevels(daily.map((c) => ({ high: c.h, low: c.l, close: c.c }))) : detectLevels(ticks.map((t) => ({ high: t.gmp, low: t.gmp, close: t.gmp })))),
    [ticks, daily, view],
  );
  const conv = (l: Level): Level => ({ ...l, price: to(l.price), band: unit === 'pct' ? (l.band / issue) * 100 : l.band });
  const levels = [...manual, ...(showAuto ? auto : [])].map(conv);
  const refs: RefLine[] = [{ price: 0, label: 'Issue price', color: C.text3 }];
  const fmt = (v: number) => (unit === 'pct' ? `${v.toFixed(Math.abs(v) < 10 ? 1 : 0)}%` : Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${+v.toFixed(1)}`);
  const lastGmp = ticks[ticks.length - 1]?.gmp;

  const pick = (p: number) => {
    const g = round(from(p));
    setManual([...manual, { id: Math.random().toString(36).slice(2), price: g, band: round(Math.max(0.5, issue * 0.004)), source: 'manual', kind: lastGmp != null && g > lastGmp ? 'resistance' : 'support' }]);
    setPicking(false);
  };

  if (!ipo.ticks.length) {
    return <EmptyState icon="clock" title="No grey-market quotes yet" body={`Dealers usually start quoting a few days before bidding opens${ipo.openDate ? ` (${fmtDate(ipo.openDate)})` : ''}. This chart fills in live.`} />;
  }

  return (
    <View>
      <View style={st.controls}>
        <FilterChips value={range} onChange={setRange} options={[['ALL', 'All'], ['SUB', 'Bidding'], ['7D', '7D'], ['3D', '3D']]} />
        <View style={[st.row, { gap: S.sm }]}>
          <Segmented style={{ flex: 1.4 }} value={view} onChange={setView} options={[['line', 'Quotes'], ['daily', 'Daily bars']]} />
          <Segmented style={{ flex: 1 }} value={unit} onChange={setUnit} options={[['abs', '₹'], ['pct', '%']]} />
        </View>
      </View>
      <View style={[{ paddingLeft: S.sm, paddingRight: 4 }, picking && st.picking]}>
        {ticks.length === 0 ? (
          <EmptyState icon="filter" title="No quotes in this range" />
        ) : view === 'line' ? (
          <LineChart
            values={ticks.map((t) => to(t.gmp))}
            levels={levels}
            refLines={refs}
            fmt={fmt}
            onPickPrice={picking ? pick : undefined}
            tooltip={(i) => {
              const t = ticks[i];
              return <>
                <TT v={fmtDateTime(t.t)} color={C.text2} />
                <TT k="GMP" v={fmtSigned(t.gmp)} color={toneColor(t.gmp)} />
                <TT v={fmtPct((t.gmp / issue) * 100)} color={toneColor(t.gmp)} />
                <TT k="Est." v={fmtPrice(issue + t.gmp)} />
              </>;
            }}
          />
        ) : (
          <CandleChart
            candles={daily.map((c) => ({ ...c, o: to(c.o), h: to(c.h), l: to(c.l), c: to(c.c) }))}
            volume={false}
            levels={levels}
            refLines={refs}
            fmt={fmt}
            onPickPrice={picking ? pick : undefined}
            tooltip={(i) => {
              const c = daily[i];
              return <>
                <TT v={fmtDate(secToIso(c.t), false)} color={C.text2} />
                <TT k="O" v={fmtNum(c.o)} /><TT k="H" v={fmtNum(c.h)} /><TT k="L" v={fmtNum(c.l)} /><TT k="C" v={fmtNum(c.c)} />
                <TT v={`${c.v} quotes`} color={C.text2} />
              </>;
            }}
          />
        )}
      </View>
      <LevelsList
        levels={[...manual.map(conv), ...(showAuto ? auto.map(conv) : [])]}
        fmt={(v) => (unit === 'pct' ? fmtPct(v) : fmtSigned(v))}
        showAuto={showAuto}
        setShowAuto={setShowAuto}
        picking={picking}
        setPicking={setPicking}
        onRemove={(id) => setManual(manual.filter((l) => l.id !== id))}
        onPin={(l) => setManual([...manual, { ...l, price: from(l.price), band: unit === 'pct' ? (l.band / 100) * issue : l.band, id: Math.random().toString(36).slice(2), source: 'manual', label: `pinned ×${l.touches}` }])}
      />
    </View>
  );
}

/* ---------------- Listing chart section ---------------- */

function ListingSection({ ipo, issue, expected }: { ipo: IpoDetail; issue: number; expected: number | null }) {
  const age = ipo.listingDate ? daysBetween(ipo.listingDate, todayIST()) : 999;
  const [iv, setIv] = useState<'15m' | '1h' | '1D' | '1W'>(age <= 10 ? '15m' : '1D');
  const [range, setRange] = useState<'L' | '1M' | '3M' | 'ALL'>(age <= 10 ? 'ALL' : '3M');
  const [showAuto, setShowAuto] = useState(true);
  const [picking, setPicking] = useState(false);
  const [manual, setManual] = useManualLevels(`${ipo.id}.price`);
  const intraday = iv === '15m' || iv === '1h';
  const listed = ipo.status === 'listed';
  const path = listed && ipo.yahooTicker && ipo.listingDate
    ? `/api/candles/${encodeURIComponent(ipo.yahooTicker)}?interval=${iv === '1W' ? '1d' : iv === '1D' ? '1d' : iv}&from=${ipo.listingDate}`
    : null;
  const q = usePoll<CandleResponse>(path, intraday ? 60_000 : 300_000);

  const candles = useMemo(() => {
    const raw = q.data?.candles ?? [];
    if (!raw.length || !ipo.listingDate) return raw;
    const start = isoToSec(ipo.listingDate);
    const days = { L: 1, '1M': 31, '3M': 92, ALL: 1e5 }[range];
    const r = raw.filter((c) => c.t >= start && c.t < start + days * 86400);
    return iv === '1W' ? toWeekly(r) : r;
  }, [q.data, range, iv, ipo.listingDate]);
  const auto = useMemo(() => detectLevels(candles.map((c) => ({ high: c.h, low: c.l, close: c.c }))), [candles]);
  const levels = [...manual, ...(showAuto ? auto : [])];
  const refs: RefLine[] = [{ price: issue, label: 'Issue', color: C.text3 }, ...(expected != null ? [{ price: expected, label: 'GMP-implied', color: C.primary }] : [])];
  const lastC = candles[candles.length - 1];

  if (!listed) return <ListingCountdown ipo={ipo} expected={expected} />;
  if (!ipo.yahooTicker) return <EmptyState icon="help-circle" title="Ticker not found" body={`Listed${ipo.listingDate ? ` on ${fmtDate(ipo.listingDate)}` : ''}, but no matching Yahoo Finance symbol responded.`} />;

  return (
    <View>
      <View style={st.controls}>
        <FilterChips value={range} onChange={setRange} options={[['L', 'Listing day'], ['1M', '1M'], ['3M', '3M'], ['ALL', 'All']]} />
        <Segmented value={iv} onChange={setIv} options={[['15m', '15m'], ['1h', '1h'], ['1D', '1D'], ['1W', '1W']]} />
      </View>
      <View style={[{ paddingLeft: S.sm, paddingRight: 4 }, picking && st.picking]}>
        {q.loading && !q.data ? <Skeleton h={280} r={R.md} style={{ marginHorizontal: S.sm }} />
          : q.error && !q.data ? <ErrorState message={q.error} onRetry={q.refresh} />
          : candles.length === 0 ? <EmptyState icon="bar-chart" title="No candles in this range" body={intraday && age > 58 ? 'Intraday data covers the last ~60 days. Try 1D or 1W.' : undefined} />
          : (
            <CandleChart
              candles={candles}
              levels={levels}
              refLines={refs}
              onPickPrice={picking ? (p) => { setManual([...manual, { id: Math.random().toString(36).slice(2), price: round(p), band: round(Math.max(0.05, issue * 0.004)), source: 'manual', kind: lastC && p > lastC.c ? 'resistance' : 'support' }]); setPicking(false); } : undefined}
              tooltip={(i) => {
                const c = candles[i];
                const prev = i > 0 ? candles[i - 1].c : issue || c.o;
                const chg = ((c.c - prev) / prev) * 100;
                return <>
                  <TT v={intraday ? fmtDateTime(c.t) : fmtDate(secToIso(c.t), false)} color={C.text2} />
                  <TT k="O" v={fmtNum(c.o)} /><TT k="H" v={fmtNum(c.h)} /><TT k="L" v={fmtNum(c.l)} /><TT k="C" v={fmtNum(c.c)} />
                  <TT v={fmtPct(chg, 2)} color={toneColor(chg)} />
                </>;
              }}
            />
          )}
      </View>
      {q.data && <Txt v="caption" color={C.text3} style={{ paddingHorizontal: S.lg, paddingTop: 4 }}>{ipo.yahooTicker} · Yahoo Finance{q.data.stale ? ' (cached)' : ''} · {relTime(q.receivedAt)}</Txt>}
      <LevelsList
        levels={levels}
        fmt={fmtPrice}
        showAuto={showAuto}
        setShowAuto={setShowAuto}
        picking={picking}
        setPicking={setPicking}
        onRemove={(id) => setManual(manual.filter((l) => l.id !== id))}
        onPin={(l) => setManual([...manual, { ...l, id: Math.random().toString(36).slice(2), source: 'manual', label: `pinned ×${l.touches}` }])}
      />
    </View>
  );
}

/* ---------------- Levels list ---------------- */

function LevelsList({ levels, fmt, showAuto, setShowAuto, picking, setPicking, onRemove, onPin }: {
  levels: Level[]; fmt: (v: number) => string; showAuto: boolean; setShowAuto: (v: boolean) => void;
  picking: boolean; setPicking: (v: boolean) => void; onRemove: (id: string) => void; onPin: (l: Level) => void;
}) {
  return (
    <View style={st.levels}>
      <View style={[st.row, { justifyContent: 'space-between' }]}>
        <Txt v="h3">Support & resistance</Txt>
        <View style={[st.row, { gap: 6 }]}>
          <Txt v="caption" color={C.text2}>Auto</Txt>
          <Switch value={showAuto} onValueChange={setShowAuto} trackColor={{ true: C.primary, false: C.borderStrong }} thumbColor="#fff" {...({ activeThumbColor: "#fff" } as object)} accessibilityLabel="Show auto-detected levels" />
        </View>
      </View>
      <Button small title={picking ? 'Tap the chart to place it…' : 'Add a level'} icon={picking ? 'x' : 'plus'} variant={picking ? 'primary' : 'secondary'} onPress={() => setPicking(!picking)} />
      {levels.length === 0 ? (
        <Txt v="small" color={C.text2}>No levels yet. Turn on Auto or add your own.</Txt>
      ) : (
        levels.map((l) => (
          <View key={l.id} style={st.levelRow}>
            <View style={[st.kind, { backgroundColor: l.kind === 'support' ? C.successSoft : C.errorSoft }]}>
              <Txt v="caption" color={l.kind === 'support' ? C.success : C.error} style={{ fontFamily: FONT.bold }}>{l.kind === 'support' ? 'S' : 'R'}</Txt>
            </View>
            <View style={{ flex: 1 }}>
              <Txt v="num" style={{ fontSize: 14 }}>{fmt(l.price)}</Txt>
              <Txt v="caption" color={C.text2}>{l.source === 'manual' ? (l.label || 'Your level') : `Auto · ${l.touches} touch${l.touches === 1 ? '' : 'es'}`}</Txt>
            </View>
            {l.source === 'manual' ? (
              <Pressable onPress={() => onRemove(l.id)} hitSlop={8} style={st.iconTap} accessibilityLabel="Remove level"><Feather name="trash-2" size={17} color={C.text2} /></Pressable>
            ) : (
              <Pressable onPress={() => onPin(l)} hitSlop={8} style={st.iconTap} accessibilityLabel="Keep this level"><Feather name="bookmark" size={17} color={C.text2} /></Pressable>
            )}
          </View>
        ))
      )}
    </View>
  );
}

/* ---------------- Timeline & quote log ---------------- */

function Timeline({ ipo }: { ipo: IpoDetail }) {
  const today = todayIST();
  const steps = ([
    ['Anchor bidding', ipo.anchorDate], ['Bidding opens', ipo.openDate], ['Bidding closes', ipo.closeDate], ['Allotment', ipo.allotmentDate],
    ['Refunds', ipo.refundDate], ['Shares credited', ipo.creditDate], ['Listing', ipo.listingDate],
  ] as [string, string | null | undefined][]).filter(([, d]) => d) as [string, string][];
  const next = steps.findIndex(([, d]) => d > today);
  return (
    <Card style={{ gap: S.md }}>
      <Txt v="h3">Timeline</Txt>
      {steps.map(([label, d], i) => {
        const done = d <= today;
        return (
          <View key={label} style={[st.row, { alignItems: 'flex-start' }]}>
            <View style={{ alignItems: 'center', width: 18 }}>
              <View style={[st.tlDot, done && { backgroundColor: C.primary, borderColor: C.primary }, i === next && { borderColor: C.primary, borderWidth: 3 }]} />
              {i < steps.length - 1 && <View style={[st.tlLine, done && { backgroundColor: C.primary }]} />}
            </View>
            <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 6 }}>
              <Txt v={i === next ? 'bodyStrong' : 'body'} color={done || i === next ? C.text : C.text2}>{label}</Txt>
              <View style={{ alignItems: 'flex-end' }}>
                <Txt v="num" style={{ fontSize: 14 }}>{fmtDate(d, false)}</Txt>
                {i === next && <Txt v="caption" color={C.primary}>{relDay(d)}</Txt>}
              </View>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

function QuoteLog({ ipo, issue }: { ipo: IpoDetail; issue: number }) {
  const [all, setAll] = useState(false);
  if (!ipo.ticks.length) return null;
  const rows = [...ipo.ticks].reverse();
  const shown = all ? rows.slice(0, 80) : rows.slice(0, 8);
  return (
    <Card style={{ gap: 2 }}>
      <View style={[st.row, { justifyContent: 'space-between', marginBottom: S.sm }]}>
        <Txt v="h3">GMP quote log</Txt>
        <Txt v="caption" color={C.text2}>{ipo.ticks.length} quotes</Txt>
      </View>
      {shown.map((t, i) => {
        const prev = rows[i + 1];
        const d = prev ? t.gmp - prev.gmp : 0;
        return (
          <View key={t.t} style={st.logRow}>
            <Txt v="small" color={C.text2} style={{ flex: 1 }}>{fmtDateTime(t.t)}</Txt>
            <Txt v="num" style={{ fontSize: 14, width: 80, textAlign: 'right' }} color={toneColor(t.gmp)}>{fmtSigned(t.gmp)}</Txt>
            <Txt v="caption" style={{ width: 54, textAlign: 'right' }} color={d > 0 ? C.success : d < 0 ? C.error : C.text3}>{d ? `${d > 0 ? '▲' : '▼'} ${Math.abs(d)}` : '·'}</Txt>
            <Txt v="small" style={{ width: 72, textAlign: 'right' }} color={C.text2}>{fmtPrice(issue + t.gmp)}</Txt>
          </View>
        );
      })}
      {rows.length > 8 && <View style={{ marginTop: S.sm }}><Button small variant="ghost" title={all ? 'Show less' : `Show more (${Math.min(80, rows.length)})`} onPress={() => setAll(!all)} /></View>}
    </Card>
  );
}

function Metric({ k, v, sub, tone }: { k: string; v: string; sub?: string; tone?: number | null }) {
  return (
    <Card style={{ flexBasis: '47%', flexGrow: 1, gap: 2, padding: S.md }}>
      <Txt v="caption" color={C.text2}>{k}</Txt>
      <Txt v="num" style={{ fontSize: 17 }} color={tone != null ? toneColor(tone) : undefined}>{v}</Txt>
      {sub ? <Txt v="caption" color={tone != null ? toneColor(tone) : C.text2}>{sub}</Txt> : null}
    </Card>
  );
}

function KV({ k, v, color }: { k: string; v: string; color?: string }) {
  return (
    <View style={{ width: '50%', paddingVertical: 6, paddingRight: S.sm }}>
      <Txt v="caption" color={C.text2}>{k}</Txt>
      <Txt v="num" style={{ fontSize: 14 }} color={color} numberOfLines={1}>{v}</Txt>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  estBox: { padding: S.md, borderRadius: R.md, backgroundColor: C.primarySoft, minWidth: 128 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S.md },
  grid2: { flexDirection: 'row', flexWrap: 'wrap' },
  controls: { paddingHorizontal: S.lg, gap: S.md, paddingBottom: S.md },
  picking: { backgroundColor: C.primarySoft },
  levels: { padding: S.lg, gap: S.md, borderTopWidth: 1, borderTopColor: C.border, marginTop: S.md },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 48 },
  kind: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  iconTap: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tlDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: C.borderStrong, backgroundColor: C.card, marginTop: 4 },
  tlLine: { width: 2, flex: 1, minHeight: 18, backgroundColor: C.border, marginTop: 2 },
  logRow: { flexDirection: 'row', alignItems: 'center', minHeight: 36, borderTopWidth: 1, borderTopColor: C.border },
});
