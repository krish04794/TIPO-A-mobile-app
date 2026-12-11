import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { C, FONT, HIT, R, S, shadow } from '../theme';
import type { Status } from '../types';
import { useWatchlist } from '../lib/storage';

/* ---------------- Typography ---------------- */

type Variant = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'small' | 'caption' | 'label' | 'num' | 'numLg' | 'numXl';
const V: Record<Variant, TextStyle> = {
  display: { fontFamily: FONT.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  h1: { fontFamily: FONT.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4 },
  h2: { fontFamily: FONT.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  h3: { fontFamily: FONT.semibold, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: FONT.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: FONT.semibold, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: FONT.regular, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: FONT.medium, fontSize: 12, lineHeight: 16 },
  label: { fontFamily: FONT.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase' },
  num: { fontFamily: FONT.semibold, fontSize: 15, fontVariant: ['tabular-nums'] },
  numLg: { fontFamily: FONT.bold, fontSize: 22, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  numXl: { fontFamily: FONT.bold, fontSize: 36, letterSpacing: -1, lineHeight: 42, fontVariant: ['tabular-nums'] },
};

export function Txt({ v = 'body', color, style, ...p }: TextProps & { v?: Variant; color?: string }) {
  return <Text {...p} style={[{ color: color ?? C.text }, V[v], style]} />;
}

export const toneColor = (n?: number | null) => (n == null || !isFinite(n) || n === 0 ? C.text : n > 0 ? C.success : C.error);

/* ---------------- Surfaces ---------------- */

export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  return <View style={[st.card, padded && { padding: S.lg }, style]}>{children}</View>;
}

/** Pressable with a subtle scale + dim feedback. */
export function Tap({ children, onPress, style, containerStyle, disabled, accessibilityLabel, role = 'button' }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; containerStyle?: StyleProp<ViewStyle>; disabled?: boolean; accessibilityLabel?: string; role?: 'button' | 'link' }) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 0 }).start();
  return (
    <Pressable style={containerStyle} onPress={onPress} disabled={disabled} onPressIn={() => to(0.97)} onPressOut={() => to(1)} accessibilityRole={role} accessibilityLabel={accessibilityLabel}>
      {({ pressed }) => <Animated.View style={[style, { transform: [{ scale }], opacity: pressed ? 0.85 : 1 }]}>{children}</Animated.View>}
    </Pressable>
  );
}

export function Button({ title, onPress, variant = 'primary', icon, disabled, small }: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'ghost'; icon?: keyof typeof Feather.glyphMap; disabled?: boolean; small?: boolean }) {
  const bg = variant === 'primary' ? C.primary : variant === 'secondary' ? C.card : 'transparent';
  const fg = variant === 'primary' ? '#FFFFFF' : C.primary;
  return (
    <Tap onPress={onPress} disabled={disabled} accessibilityLabel={title}
      style={[st.btn, { backgroundColor: bg, height: small ? 40 : HIT, opacity: disabled ? 0.45 : 1 }, variant === 'secondary' && { borderWidth: 1, borderColor: C.border }]}>
      {icon && <Feather name={icon} size={17} color={fg} />}
      <Txt v="bodyStrong" color={fg} style={small && { fontSize: 14 }}>{title}</Txt>
    </Tap>
  );
}

/* ---------------- Chips, badges, segmented ---------------- */

const STATUS: Record<Status, { label: string; fg: string; bg: string }> = {
  open: { label: 'Open', fg: C.success, bg: C.successSoft },
  upcoming: { label: 'Upcoming', fg: C.primary, bg: C.primarySoft },
  closed: { label: 'Closed', fg: C.warn, bg: C.warnSoft },
  listed: { label: 'Listed', fg: C.text2, bg: '#F1F5F9' },
};

export function StatusBadge({ status }: { status: Status }) {
  const s = STATUS[status];
  return (
    <View style={[st.badge, { backgroundColor: s.bg }]}>
      <View style={[st.dot, { backgroundColor: s.fg }]} />
      <Txt v="caption" color={s.fg}>{s.label}</Txt>
    </View>
  );
}

export function Chip({ label }: { label: string }) {
  return <View style={st.chip}><Txt v="caption" color={C.text2}>{label}</Txt></View>;
}

/** Pill segmented control; each segment is a full 40px touch target. */
export function Segmented<T extends string>({ value, onChange, options, style }: { value: T; onChange: (v: T) => void; options: [T, string][]; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[st.seg, style]} accessibilityRole="tablist">
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} style={[st.segItem, on && st.segOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Txt v="caption" color={on ? C.text : C.text2} style={{ fontFamily: on ? FONT.semibold : FONT.medium }}>{label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Scrollable filter chips (single-select). */
export function FilterChips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} style={[st.fchip, on && st.fchipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
            <Txt v="caption" color={on ? '#FFFFFF' : C.text2}>{label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------- Identity ---------------- */

const AV = ['#2563EB', '#7C3AED', '#0891B2', '#059669', '#D97706', '#DB2777', '#4F46E5', '#0D9488'];
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const c = AV[h % AV.length];
  const w = name.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean);
  const initials = (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2)).toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: c + '18', alignItems: 'center', justifyContent: 'center' }}>
      <Txt v="bodyStrong" color={c} style={{ fontSize: size * 0.36 }}>{initials}</Txt>
    </View>
  );
}

export function WatchStar({ id, size = 20 }: { id: number; size?: number }) {
  const w = useWatchlist();
  const on = w.has(id);
  return (
    <Pressable onPress={() => w.toggle(id)} hitSlop={12} style={st.star} accessibilityRole="button" accessibilityLabel={on ? 'Remove from watchlist' : 'Add to watchlist'}>
      <FontAwesome name={on ? 'star' : 'star-o'} size={size} color={on ? '#F59E0B' : C.text3} />
    </Pressable>
  );
}

/* ---------------- Section header ---------------- */

export function SectionHeader({ title, count, action, onAction }: { title: string; count?: number; action?: string; onAction?: () => void }) {
  return (
    <View style={st.sh}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <Txt v="h2">{title}</Txt>
        {count != null && <View style={st.count}><Txt v="caption" color={C.text2}>{count}</Txt></View>}
      </View>
      {action && (
        <Pressable onPress={onAction} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32 }}>
          <Txt v="caption" color={C.primary} style={{ fontFamily: FONT.semibold }}>{action}</Txt>
          <Feather name="chevron-right" size={15} color={C.primary} />
        </Pressable>
      )}
    </View>
  );
}

/* ---------------- States ---------------- */

export function EmptyState({ icon = 'inbox', title, body, action, onAction }: { icon?: keyof typeof Feather.glyphMap; title: string; body?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={st.state}>
      <View style={st.stateIcon}><Feather name={icon} size={24} color={C.primary} /></View>
      <Txt v="h3" style={{ textAlign: 'center' }}>{title}</Txt>
      {body && <Txt v="small" color={C.text2} style={{ textAlign: 'center', maxWidth: 300 }}>{body}</Txt>}
      {action && onAction && <View style={{ marginTop: S.sm, alignSelf: 'stretch' }}><Button title={action} onPress={onAction} variant="secondary" /></View>}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={st.state}>
      <View style={[st.stateIcon, { backgroundColor: C.errorSoft }]}><Feather name="wifi-off" size={24} color={C.error} /></View>
      <Txt v="h3">Couldn't load live data</Txt>
      <Txt v="small" color={C.text2} style={{ textAlign: 'center', maxWidth: 300 }}>{message}. Check that the Tipo server is running and reachable from this device.</Txt>
      <View style={{ marginTop: S.sm, alignSelf: 'stretch' }}><Button title="Try again" icon="refresh-cw" onPress={onRetry} /></View>
    </View>
  );
}

/** Shimmering placeholder block. */
export function Skeleton({ h = 16, w = '100%', r = 8, style }: { h?: number; w?: number | `${number}%`; r?: number; style?: StyleProp<ViewStyle> }) {
  const o = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(o, { toValue: 1, duration: 650, useNativeDriver: true }),
      Animated.timing(o, { toValue: 0.5, duration: 650, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [o]);
  return <Animated.View style={[{ height: h, width: w, borderRadius: r, backgroundColor: '#E8EDF4', opacity: o }, style]} />;
}

/** Fade + rise on mount. */
export function FadeIn({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 280, delay, useNativeDriver: true }).start();
  }, [a, delay]);
  return <Animated.View style={[style, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>{children}</Animated.View>;
}

export function LiveDot({ ok = true }: { ok?: boolean }) {
  const s = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ok) return;
    const a = Animated.loop(Animated.timing(s, { toValue: 1, duration: 1600, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [s, ok]);
  const color = ok ? C.success : C.warn;
  return (
    <View style={{ width: 10, height: 10, alignItems: 'center', justifyContent: 'center' }}>
      {ok && <Animated.View style={{ position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: color, opacity: s.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: s.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }] }} />}
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.border, ...shadow },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.sm, borderRadius: R.md, paddingHorizontal: S.lg },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: R.pill, alignSelf: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: '#F1F5F9' },
  seg: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderRadius: R.md, padding: 3 },
  segItem: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 9, paddingHorizontal: 8 },
  segOn: { backgroundColor: C.card, ...shadow, shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  fchip: { minHeight: 36, paddingHorizontal: 14, borderRadius: R.pill, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, justifyContent: 'center' },
  fchipOn: { backgroundColor: C.secondary, borderColor: C.secondary },
  star: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  sh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: S.md },
  count: { backgroundColor: '#F1F5F9', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 1 },
  state: { alignItems: 'center', gap: S.sm, paddingVertical: 36, paddingHorizontal: S.xl },
  stateIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
});
