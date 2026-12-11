import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { C, FONT, R, S } from '../theme';
import { Card, Segmented, Txt } from './ui';
import { ALL_METRICS, METRIC_GROUPS, SOURCE_SHORT, fmtMetric, periodTag, type MetricDef, type Metrics, type MetricValue } from '../lib/sector';

export interface Entity {
  id: string;
  name: string;
  short: string; // ticker or "IPO"
  kind: 'ipo' | 'company';
  metrics: Metrics;
}

const PEER = '#64748B'; // every listed peer shares one colour; the IPO is the only highlighted series

/** Compare entities metric-by-metric. The first entity with kind 'ipo' (if any) is the baseline. */
export function ComparisonView({ entities }: { entities: Entity[] }) {
  const [mode, setMode] = useState<'cards' | 'table'>('cards');
  const baseline = entities.find((e) => e.kind === 'ipo') ?? null;
  return (
    <View style={{ gap: S.lg }}>
      <Segmented value={mode} onChange={setMode} options={[['cards', 'Charts'], ['table', 'Table']]} />
      {mode === 'cards' ? (
        METRIC_GROUPS.map((g) => (
          <View key={g.title} style={{ gap: S.md }}>
            <Txt v="label" color={C.text2}>{g.title}</Txt>
            {g.note && baseline && (
              <View style={st.notice}>
                <Feather name="info" size={14} color={C.warn} />
                <Txt v="caption" color={C.warn} style={{ flex: 1 }}>{g.note}</Txt>
              </View>
            )}
            {g.metrics.map((m) => <MetricCard key={m.key} def={m} entities={entities} baseline={baseline} />)}
          </View>
        ))
      ) : (
        <CompareTable entities={entities} />
      )}
      <Sources entities={entities} />
    </View>
  );
}

function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function MetricCard({ def, entities, baseline }: { def: MetricDef; entities: Entity[]; baseline: Entity | null }) {
  const [open, setOpen] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const vals = entities.map((e) => e.metrics[def.key]?.value ?? null);
  const maxAbs = Math.max(...vals.map((v) => (v == null ? 0 : Math.abs(v))), 1e-9);
  const base = baseline?.metrics[def.key];
  const peerVals = entities.filter((e) => e !== baseline).map((e) => e.metrics[def.key]?.value).filter((v): v is number => v != null);
  const med = median(peerVals);
  const baseTag = periodTag(base);
  const available = vals.filter((v) => v != null).length;

  let diff: string | null = null;
  if (base && med != null) {
    if (def.unit === 'pct') diff = `${base.value - med >= 0 ? '+' : '−'}${Math.abs(base.value - med).toFixed(1)} pts vs peer median`;
    else if (med !== 0 && Math.sign(med) === Math.sign(base.value)) diff = `${(base.value / med).toFixed(1)}× the peer median`;
  }

  return (
    <Card style={{ gap: S.sm }}>
      <View style={[st.row, { justifyContent: 'space-between' }]}>
        <Pressable onPress={() => setHelp(!help)} style={[st.row, { gap: 6, flex: 1 }]} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${def.label}: what this means`}>
          <Txt v="h3">{def.label}</Txt>
          <Feather name="help-circle" size={14} color={C.text3} />
        </Pressable>
        {med != null && <Txt v="caption" color={C.text2}>{baseline ? 'Peer median' : 'Median'} {fmtMetric(med, def.unit, true)}</Txt>}
      </View>
      {help && <Txt v="caption" color={C.text2}>{def.help}</Txt>}
      {diff && base && (
        <View style={st.diff}>
          <Txt v="caption" color={C.primary} style={{ fontFamily: FONT.semibold }}>IPO: {diff}</Txt>
        </View>
      )}
      {available === 0 ? (
        <Txt v="small" color={C.text3}>Not available for these companies.</Txt>
      ) : (
        entities.map((e) => {
          const mv = e.metrics[def.key];
          const v = mv?.value ?? null;
          const tag = periodTag(mv);
          const mismatch = !!(base && mv && e !== baseline && mv.basis === 'reported' && base.basis === 'reported' && tag !== baseTag);
          const w = v == null ? 0 : Math.max(2, (Math.abs(v) / maxAbs) * 100);
          const color = v != null && v < 0 ? C.error : e.kind === 'ipo' ? C.primary : PEER;
          const isOpen = open === e.id;
          return (
            <Pressable key={e.id} onPress={() => mv && setOpen(isOpen ? null : e.id)} style={st.barRow} accessibilityRole="button" accessibilityLabel={`${e.name} ${def.label} ${fmtMetric(v, def.unit)}`}>
              <View style={st.row}>
                <Txt v="caption" style={{ width: 92, fontFamily: e.kind === 'ipo' ? FONT.bold : FONT.medium }} color={e.kind === 'ipo' ? C.primary : C.text} numberOfLines={1}>{e.short}</Txt>
                <View style={st.track}>
                  {v != null && <View style={[st.fill, { width: `${w}%`, backgroundColor: color }]} />}
                </View>
                <Txt v="num" style={{ fontSize: 13, minWidth: 82, textAlign: 'right' }} color={v == null ? C.text3 : v < 0 ? C.error : C.text}>{fmtMetric(v, def.unit, true)}</Txt>
              </View>
              <View style={[st.row, { paddingLeft: 92 + S.sm, gap: 6 }]}>
                {mv ? (
                  <View style={[st.tag, mismatch && st.tagWarn]}>
                    <Txt v="caption" color={mismatch ? C.warn : C.text2} style={{ fontSize: 10.5 }}>{tag}{mismatch ? ' · different period' : ''}</Txt>
                  </View>
                ) : (
                  <Txt v="caption" color={C.text3} style={{ fontSize: 10.5 }}>{e.metrics.revenue ? 'Not reported' : 'Unavailable'}</Txt>
                )}
                {def.key === 'promoterHolding' && e.metrics.promoterHoldingPost && (
                  <Txt v="caption" color={C.text2} style={{ fontSize: 10.5 }}>→ {fmtMetric(e.metrics.promoterHoldingPost.value, 'pct')} post-issue</Txt>
                )}
              </View>
              {isOpen && mv && (
                <Txt v="caption" color={C.text2} style={{ paddingLeft: 92 + S.sm, marginTop: 2 }}>
                  {[mv.note, mv.period, mv.statement, `Source: ${SOURCE_SHORT(mv.source)}${mv.origin === 'admin' ? ' (entered by admin)' : ''}`].filter(Boolean).join(' · ')}
                </Txt>
              )}
            </Pressable>
          );
        })
      )}
    </Card>
  );
}

/** Metric rows × entity columns. Metric labels stay pinned on the left; entities scroll sideways. */
function CompareTable({ entities }: { entities: Entity[] }) {
  const COL = 112;
  return (
    <Card padded={false} style={{ flexDirection: 'row', overflow: 'hidden' }}>
      <View style={{ width: 128, borderRightWidth: 1, borderRightColor: C.border, backgroundColor: '#FBFCFE' }}>
        <View style={[st.cell, st.headCell]}><Txt v="label" color={C.text3}>Metric</Txt></View>
        {ALL_METRICS.map((m) => (
          <View key={m.key} style={st.cell}><Txt v="caption" style={{ fontFamily: FONT.semibold }} numberOfLines={2}>{m.label}</Txt></View>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View>
          <View style={{ flexDirection: 'row' }}>
            {entities.map((e) => (
              <View key={e.id} style={[st.cell, st.headCell, { width: COL }]}>
                <Txt v="caption" color={e.kind === 'ipo' ? C.primary : C.text} style={{ fontFamily: FONT.bold }} numberOfLines={1}>{e.short}</Txt>
              </View>
            ))}
          </View>
          {ALL_METRICS.map((m) => (
            <View key={m.key} style={{ flexDirection: 'row' }}>
              {entities.map((e) => {
                const mv = e.metrics[m.key];
                return (
                  <View key={e.id} style={[st.cell, { width: COL }, e.kind === 'ipo' && { backgroundColor: C.primarySoft }]}>
                    <Txt v="num" style={{ fontSize: 13 }} color={mv == null ? C.text3 : mv.value < 0 ? C.error : C.text}>{fmtMetric(mv?.value, m.unit, true)}</Txt>
                    <Txt v="caption" color={C.text3} style={{ fontSize: 10 }}>{mv ? periodTag(mv) : ''}</Txt>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </Card>
  );
}

function Sources({ entities }: { entities: Entity[] }) {
  const seen = new Map<string, { source: string; url: string | null; who: string[] }>();
  for (const e of entities) {
    for (const mv of Object.values(e.metrics) as (MetricValue | undefined)[]) {
      if (!mv) continue;
      const k = `${mv.source}|${mv.sourceUrl}`;
      const cur = seen.get(k) ?? { source: mv.source, url: mv.sourceUrl, who: [] };
      if (!cur.who.includes(e.short)) cur.who.push(e.short);
      seen.set(k, cur);
    }
  }
  if (!seen.size) return null;
  return (
    <Card style={{ gap: S.sm }}>
      <Txt v="h3">Sources & basis</Txt>
      <Txt v="caption" color={C.text2}>
        Figures are as reported. Tap any bar to see its period, statement and source. "Derived" ratios are calculated from reported figures. No figure is estimated.
      </Txt>
      {[...seen.values()].map((s) => (
        <Pressable key={s.source + s.url} disabled={!s.url} onPress={() => s.url && Linking.openURL(s.url)} style={[st.row, { minHeight: 36 }]} accessibilityRole={s.url ? 'link' : undefined}>
          <Feather name={s.url ? 'external-link' : 'file-text'} size={13} color={C.text2} />
          <Txt v="caption" color={C.text2} style={{ flex: 1 }} numberOfLines={2}>
            <Txt v="caption" style={{ fontFamily: FONT.semibold }}>{s.who.join(', ')}</Txt> · {s.source}
          </Txt>
        </Pressable>
      ))}
      <Txt v="caption" color={C.text3}>For research only. Not a recommendation to buy, sell or apply.</Txt>
    </Card>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  barRow: { paddingVertical: 6, minHeight: 44, justifyContent: 'center' },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: '#F1F5F9', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  tag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, backgroundColor: '#F1F5F9' },
  tagWarn: { backgroundColor: C.warnSoft },
  diff: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: C.primarySoft },
  notice: { flexDirection: 'row', gap: 8, padding: S.md, borderRadius: R.md, backgroundColor: C.warnSoft, borderWidth: 1, borderColor: '#FDE68A' },
  cell: { height: 52, justifyContent: 'center', paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: C.border },
  headCell: { height: 40, backgroundColor: '#F8FAFC' },
});
