import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AlarmClock, Archive, BatteryWarning, Bell, Bold, BookOpen, CalendarClock, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight,
  ChevronUp, CircleAlert, CircleHelp, CircleMinus, CircleStop, Clock, Code, Database, Download, EyeOff, FileText, Flag, FlaskConical, Globe,
  Hand, Hourglass, House, Info, KeyRound, Layers, Library, Lock, Mail, Moon, Package, Pause, Play, Plus, Repeat, RotateCcw, Scale, Search,
  Server, Settings as Gear, Share, Share2, ShieldAlert, Smartphone, Sparkles, Star, Stethoscope, Store, Sun, Trash2, Type, Upload, User,
  Utensils, Volume2, X,
} from 'lucide-react-native';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Pressable, PressableProps, RefreshControl, ScrollView, StyleProp,
  StyleSheet, Text, TextInput, TextInputProps, TextProps, TextStyle, View, ViewStyle,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Reanimated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { SLIDE, useTabInset } from '@/components/TabBar';
import { useSettings } from '@/lib/settings';
import { CRIMSON, medColor, radius, scaled, space, type, useColors } from '@/lib/theme';

/** Every icon in the app (Lucide line art). Add new ones here, nowhere else. */
const ICONS = {
  'add': Plus, 'alarm': AlarmClock, 'alert-circle': CircleAlert, 'archive': Archive, 'batch-alert': ShieldAlert,
  'calendar': CalendarDays, 'check': Check, 'chevron-back': ChevronLeft, 'chevron-down': ChevronDown, 'chevron-forward': ChevronRight, 'chevron-up': ChevronUp,
  'close': X, 'document-text': FileText, 'expiry': CalendarClock, 'flask': FlaskConical, 'hand': Hand,
  'hourglass': Hourglass, 'info': Info, 'library': Library, 'medkit': Stethoscope, 'notifications': Bell,
  'search': Search, 'server': Server, 'settings': Gear, 'share': Share, 'sparkles': Sparkles, 'stop': CircleStop,
  'storefront': Store, 'time': Clock, 'trash': Trash2,
  'battery': BatteryWarning, 'bold': Bold, 'book': BookOpen, 'help': CircleHelp, 'minus': CircleMinus, 'code': Code, 'database': Database,
  'download': Download, 'eye-off': EyeOff, 'flag': Flag, 'globe': Globe, 'home': House, 'key': KeyRound, 'layers': Layers, 'lock': Lock,
  'mail': Mail, 'moon': Moon, 'package': Package, 'pause': Pause, 'play': Play, 'repeat': Repeat, 'restore': RotateCcw, 'scale': Scale,
  'phone': Smartphone, 'star': Star, 'share-app': Share2, 'sun': Sun, 'type': Type, 'upload': Upload, 'user': User, 'meal': Utensils,
  'volume': Volume2,
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, color, strokeWidth }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  const G = ICONS[name];
  return <G size={size} color={color} strokeWidth={strokeWidth ?? 1.75} />;
}

const BOLDER: Record<string, string> = { HostGrotesk_400Regular: 'HostGrotesk_500Medium', JetBrainsMono_400Regular: 'JetBrainsMono_500Medium' };

/** Text in the type scale, so sizes never drift. Grows with Settings → Text size unless fixed (grids, the alarm clock). */
export function T({ v = 'body', color, style, fixed, ...p }: TextProps & { v?: keyof typeof type; color?: string; fixed?: boolean }) {
  const c = useColors();
  const { textScale: k, bold } = useSettings().settings;
  const base: TextStyle = StyleSheet.flatten([type[v], { color: color ?? c.fg }, style]) ?? {};
  // Settings → Bold text: regular weights step up to medium (the heaviest face loaded).
  const heavier = bold && base.fontFamily ? BOLDER[base.fontFamily] : undefined;
  const flat = heavier ? { ...base, fontFamily: heavier } : base;
  return <Text {...p} style={fixed ? flat : scaled(flat, k)} />;
}

// ---------- motion: native-driver only, so nothing runs on the JS thread per frame ----------

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable that springs down a little while held. Static style only (no pressed callback): the dip is the feedback. */
export function Tap({ style, dip = 0.97, onPressIn, onPressOut, ...p }: Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>; dip?: number;
}) {
  const [v] = useState(() => new Animated.Value(0));
  const still = useSettings().settings.reduceMotion;
  const go = (n: number) => !still && Animated.spring(v, { toValue: n, useNativeDriver: true, speed: 40, bounciness: n ? 0 : 6 }).start();
  const base = StyleSheet.flatten(style)?.opacity ?? 1;
  return (
    <AnimatedPressable {...p} onPressIn={(e) => { go(1); onPressIn?.(e); }} onPressOut={(e) => { go(0); onPressOut?.(e); }}
      style={[style, {
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [Number(base), Number(base) * 0.85] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, dip] }) }],
      }]} />
  );
}

/** Each time a screen gains focus its content fades in and rises 16 px (320 ms). */
function useEntrance() {
  const [v] = useState(() => new Animated.Value(0));
  const still = useSettings().settings.reduceMotion;
  useFocusEffect(useCallback(() => {
    if (still) { v.setValue(1); return; } // Settings → Reduce motion
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, still]));
  return { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] };
}

/** A list row that fades in and rises 12 px when it mounts, each one 45 ms after the one above it. */
export function Rise({ i = 0, children }: { i?: number; children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(0));
  const still = useSettings().settings.reduceMotion;
  useEffect(() => {
    if (still) { v.setValue(1); return; }
    Animated.timing(v, { toValue: 1, duration: 340, delay: Math.min(i, 12) * 45, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, still, i]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>{children}</Animated.View>;
}

// ---------- dose token: the form's glyph on the colour picked for that medicine ----------

const GLYPH = {
  tablet: <><Ellipse cx="20" cy="18.5" rx="8" ry="4.6" /><Path d="M12 18.5v2.6c0 2.5 3.6 4.6 8 4.6s8-2.1 8-4.6v-2.6" /></>,
  capsule: <G transform="rotate(-35 20 20)"><Rect x="11" y="15.5" width="18" height="9" rx="4.5" /></G>,
  syrup: <><Path d="M17.5 11h5v3l2.5 2.5V27a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2V16.5l2.5-2.5z" /><Path d="M15 21h10" /></>,
  drops: <Path d="M20 11.5c3.4 4.3 5.8 7.3 5.8 10.2a5.8 5.8 0 0 1-11.6 0c0-2.9 2.4-5.9 5.8-10.2z" />,
  injection: <G transform="rotate(-45 20 20)"><Rect x="14" y="17" width="11" height="6" rx="1.2" />
    <Path d="M25 20h3.5M28.5 16.5v7M14 20H9M17.5 17v2.4M20.5 17v2.4" /></G>,
  churna: <><Path d="M14 16h12v10.5a2.5 2.5 0 0 1-2.5 2.5h-7a2.5 2.5 0 0 1-2.5-2.5zM13 12h14v4H13z" /><Path d="M17 21.5h6" /></>,
};
export type Form = keyof typeof GLYPH;

/** Product dosage form → glyph. Anything else (gel, cream, kit…) draws as a tablet. */
export function formOf(dosageForm: string | null | undefined): Form {
  const f = (dosageForm ?? '').toLowerCase();
  if (/capsule/.test(f)) return 'capsule';
  if (/syrup|suspension|solution|liquid|tonic/.test(f)) return 'syrup';
  if (/drop/.test(f)) return 'drops';
  if (/inject|vial|ampoule/.test(f)) return 'injection';
  if (/churna|powder|granule|sachet/.test(f)) return 'churna';
  return 'tablet';
}

export function Token({ form, color, size = 44 }: { form: Form; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.36, alignItems: 'center', justifyContent: 'center',
      backgroundColor: `${color}24`, borderWidth: 1, borderColor: `${color}4D` }}>
      <Svg width={size * 0.62} height={size * 0.62} viewBox="8 8 24 24" fill="none" stroke={color} strokeWidth={1.7}
        strokeLinecap="round" strokeLinejoin="round">
        {GLYPH[form]}
        {form === 'capsule' ? <Path d="M20 15.5h4.5a4.5 4.5 0 0 1 0 9H20z" fill={color} fillOpacity={0.55} transform="rotate(-35 20 20)" /> : null}
      </Svg>
    </View>
  );
}

/** A medicine's token, in the colour picked for it. */
export function MedToken({ id, form, size }: { id: number; form: string | null | undefined; size?: number }) {
  const { settings } = useSettings();
  return <Token form={formOf(form)} color={medColor(id, settings.medColors)} size={size} />;
}

// ---------- data loading ----------

/** Load data when the screen gains focus; pull-to-refresh reloads. */
export function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true); // true until the first load ends, so the screen never starts blank
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fn());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [fn]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  return { data, error, loading, reload, setData };
}

// ---------- the screen ----------

/** The soft, wide crimson warmth at the top of every screen (Settings → Look → Flat turns it off). */
function Glow() {
  const { settings } = useSettings();
  if (settings.look === 'flat') return null;
  return (
    <Svg pointerEvents="none" style={[StyleSheet.absoluteFill, { height: 520 }]} width="100%" height={520}>
      <Defs>
        <RadialGradient id="glow" cx="50%" cy="0%" rx="80%" ry="62%" fx="50%" fy="0%">
          <Stop offset="0" stopColor="#821A26" stopOpacity={0.42} />
          <Stop offset="1" stopColor="#821A26" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="520" fill="url(#glow)" />
    </Svg>
  );
}

/** Round icon button in the nav row (back, close, settings). */
export function RoundButton({ icon, onPress, label, testID }: { icon: IconName; onPress: () => void; label: string; testID?: string }) {
  const c = useColors();
  return (
    <Tap testID={testID} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} dip={0.9}
      style={[s.round, { backgroundColor: c.fill, borderColor: c.sep }]}>
      <Icon name={icon} size={18} color={c.fg} />
    </Tap>
  );
}

/** Every screen: optional nav row (round back or close button, right action), small line over a 28 title, scrolling body.
 * KeyboardAvoidingView shrinks the scroll area above the keyboard (Android draws edge-to-edge and no longer resizes). */
export function Screen({ title, eyebrow, back, close, right, children, loading, onRefresh, testID, footer, bottomSpace = 40 }: {
  title?: string; eyebrow?: string; back?: string; close?: boolean; right?: ReactNode; children: ReactNode; loading?: boolean;
  onRefresh?: () => void; testID?: string; footer?: ReactNode; bottomSpace?: number;
}) {
  const c = useColors();
  const top = useSafeAreaInsets().top;
  const bottom = bottomSpace + useTabInset();
  const enter = useEntrance();
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg }}>
      <Glow />
      <ScrollView testID={testID} style={{ flex: 1, marginTop: top }}
        contentContainerStyle={{ paddingHorizontal: 18, paddingTop: space.sm, paddingBottom: bottom }}
        keyboardShouldPersistTaps="handled" overScrollMode="never" bounces={!!onRefresh}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!loading} onRefresh={onRefresh} tintColor={c.fg2} colors={[c.red]} progressBackgroundColor={c.solid} /> : undefined}>
        <Animated.View style={[{ gap: space.md }, enter]}>
        {(back || close || right) ? (
          <View style={s.navTop}>
            {back || close ? (
              <RoundButton testID="nav-back" icon={close ? 'close' : 'chevron-back'} label={close ? 'Close' : `Back to ${back}`}
                onPress={() => router.back()} />
            ) : <View />}
            {right}
          </View>
        ) : null}
        {title ? (
          <View style={{ marginBottom: space.xs }}>
            {eyebrow ? <T v="footnote" color={c.fg2}>{eyebrow}</T> : null}
            <T v="title" accessibilityRole="header">{title}</T>
          </View>
        ) : null}
        {children}
        </Animated.View>
      </ScrollView>
      {footer}
    </KeyboardAvoidingView>
  );
}

/** Quiet label over a group ("Later today", "Changes and visits"), with an optional action on the right. */
export function GroupLabel({ children, right }: { children: string; right?: ReactNode }) {
  const c = useColors();
  return (
    <View style={s.groupLabel}>
      <T v="footnote" color={c.fg2}>{children}</T>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress, testID, label }: {
  children: ReactNode; style?: ViewStyle; onPress?: () => void; testID?: string; label?: string;
}) {
  const c = useColors();
  const body = [s.card, { backgroundColor: c.card, borderColor: c.sep }, style];
  return onPress ? (
    <Tap testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} dip={0.98}
      style={body}>{children}</Tap>
  ) : <View testID={testID} style={body}>{children}</View>;
}

/** A plain list row: optional left (time, token), title and detail, optional right, chevron when it opens something. */
export function Row({ title, sub, left, right, onPress, testID, last, label, tint }: {
  title: string; sub?: string | null; left?: ReactNode; right?: ReactNode; onPress?: () => void; testID?: string;
  last?: boolean; label?: string; tint?: string;
}) {
  const c = useColors();
  const inner = (
    <View style={[s.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.sep }]}>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v="headline" color={tint}>{title}</T>
        {sub ? <T v="footnote" color={c.fg2} style={{ marginTop: 2 }}>{sub}</T> : null}
      </View>
      {right}
      {onPress ? <Icon name="chevron-forward" size={16} color={c.fg3} /> : null}
    </View>
  );
  return onPress ? (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label ?? title} onPress={onPress}
      style={({ pressed }) => pressed && { opacity: 0.6 }}>{inner}</Pressable>
  ) : <View testID={testID}>{inner}</View>;
}

/** Status chip: a dot and a word. red = alert, amber = runs out or late, mint = taken, plain = neutral. */
export function Pill({ text, tone = 'plain', testID }: { text: string; tone?: 'red' | 'amber' | 'mint' | 'plain'; testID?: string }) {
  const c = useColors();
  const [fg, bg] = tone === 'red' ? [c.red2, c.redSoft] : tone === 'amber' ? [c.amber, c.amberSoft]
    : tone === 'mint' ? [c.mint, c.mintSoft] : [c.fg2, c.fill];
  return (
    <View testID={testID} style={[s.pill, { backgroundColor: bg }]}>
      {tone !== 'plain' ? <View style={[s.dot, { backgroundColor: fg }]} /> : null}
      <T v="caption" color={fg}>{text}</T>
    </View>
  );
}

/** primary = crimson (one per screen, where you act) · plain = tonal · danger = tonal with crimson text ·
 * destructive = crimson, for the confirm button of an irreversible action. small = the 36 px header size. */
export function Button({ title, onPress, testID, kind = 'primary', disabled, busy, icon, small }: {
  title: string; onPress: () => void; testID?: string; kind?: 'primary' | 'plain' | 'danger' | 'destructive'; disabled?: boolean;
  busy?: boolean; icon?: IconName; small?: boolean;
}) {
  const c = useColors();
  const red = kind === 'primary' || kind === 'destructive';
  const fg = red ? '#FFFFFF' : kind === 'danger' ? c.red2 : c.fg;
  return (
    <Tap testID={testID} accessibilityRole="button" accessibilityLabel={title}
      accessibilityState={{ disabled: !!(disabled || busy) }} disabled={disabled || busy} onPress={onPress}
      style={[s.button, small && s.buttonSmall, red ? { boxShadow: `0 8px 20px -8px ${c.glow}` } : { backgroundColor: c.fill, borderColor: c.sep, borderWidth: 1 },
        { opacity: disabled ? 0.4 : 1 }]}>
      {red ? <LinearGradient colors={CRIMSON} style={[StyleSheet.absoluteFill, { borderRadius: small ? 12 : radius.button }]} /> : null}
      {busy ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} /> : null}
          {/* One centred line, never a ragged wrap; keep labels short rather than shrinking the font. */}
          <T v="headline" color={fg} numberOfLines={1} style={[{ flexShrink: 1, textAlign: 'center' }, small && { fontSize: 14 }]}>{title}</T>
        </>
      )}
    </Tap>
  );
}

/** Selectable pill (times, forms, routes, settings choices). Selected = lit glass. */
export function Chip({ text, on, onPress, testID, label, role = 'radio', icon, small, mono }: {
  text: string; on: boolean; onPress: () => void; testID?: string; label?: string; role?: 'radio' | 'checkbox' | 'tab';
  icon?: IconName; small?: boolean; mono?: boolean;
}) {
  const c = useColors();
  const fg = on ? c.fg : c.fg2;
  return (
    <Tap testID={testID} accessibilityRole={role} accessibilityState={role === 'tab' ? { selected: on } : { checked: on }}
      accessibilityLabel={label ?? text} onPress={onPress} dip={0.94}
      style={[s.chip, small && s.chipSmall, { backgroundColor: on ? c.fill2 : c.fill, borderColor: on ? c.edge : c.sep }]}>
      {icon ? <Icon name={icon} size={16} color={on ? c.red2 : fg} /> : null}
      <T v={mono ? 'mono' : small ? 'footnote' : 'callout'} color={fg} numberOfLines={1} style={on && !mono && { fontFamily: type.headline.fontFamily }}>{text}</T>
    </Tap>
  );
}

/** Segmented filter or switch: parts in one rounded track (Current / Past / Expiry, Next dose / Today). A lit block
 * slides under the picked part on the UI thread, and can be dragged sideways; letting go picks the part under it. */
export function Segmented<K extends string>({ options, value, onChange, testID, compact }: {
  options: [K, string][]; value: K | ''; onChange: (k: K) => void; testID: string; compact?: boolean; // '' = none picked yet
}) {
  const c = useColors();
  const still = useSettings().settings.reduceMotion;
  const n = options.length;
  const picked = options.findIndex(([k]) => k === value); // -1: none picked, no block
  const [boxes, setBoxes] = useState<{ x: number; w: number }[]>([]);
  const xs = useSharedValue<number[]>([]), ws = useSharedValue<number[]>([]);
  const pos = useSharedValue(Math.max(picked, 0)), from = useSharedValue(0);
  useEffect(() => {
    if (picked >= 0) pos.set(still ? picked : withSpring(picked, SLIDE));
  }, [picked, still, pos]);
  const measured = boxes.length === n && boxes.every(Boolean);
  useEffect(() => { if (measured) { xs.set(boxes.map((b) => b.x)); ws.set(boxes.map((b) => b.w)); } }, [boxes, measured, xs, ws]);

  const pick = (i: number) => { const k = options[i][0]; if (k !== value) onChange(k); else pos.set(withSpring(i, SLIDE)); };
  const pan = usePanGesture({
    enabled: picked >= 0 && measured,
    activeOffsetX: [-8, 8],
    failOffsetY: [-14, 14],
    onActivate: () => { 'worklet'; from.set(pos.value); },
    onUpdate: (e) => {
      'worklet';
      const avg = ws.value.reduce((a, b) => a + b, 0) / Math.max(ws.value.length, 1);
      if (avg) pos.set(Math.min(Math.max(from.value + e.translationX / avg, 0), n - 1));
    },
    onDeactivate: () => {
      'worklet';
      const r = Math.round(pos.value);
      pos.set(withSpring(r, SLIDE));
      scheduleOnRN(pick, r);
    },
  });
  const block = useAnimatedStyle(() => {
    if (xs.value.length !== n) return { opacity: 0 };
    const idx = xs.value.map((_, i) => i);
    return { opacity: 1, width: interpolate(pos.value, idx, ws.value, Extrapolation.CLAMP),
      transform: [{ translateX: interpolate(pos.value, idx, xs.value, Extrapolation.CLAMP) }] };
  });
  return (
    <GestureDetector gesture={pan}>
      <View accessibilityRole="tablist" style={[s.seg, compact && s.segCompact, { backgroundColor: c.fill, borderColor: compact ? 'transparent' : c.sep }]}>
        {picked >= 0 ? (
          <Reanimated.View pointerEvents="none" style={[s.segBlock, { top: compact ? 3 : 4, bottom: compact ? 3 : 4, backgroundColor: c.fill2 }, block]} />
        ) : null}
        {options.map(([k, label], i) => {
          const on = k === value;
          return (
            <Pressable key={k} testID={`${testID}-${k}`} accessibilityRole="tab" accessibilityState={{ selected: on }}
              accessibilityLabel={label} onPress={() => onChange(k)}
              onLayout={(e) => { const { x, width } = e.nativeEvent.layout; setBoxes((bs) => { const nb = [...bs]; nb[i] = { x, w: width }; return nb; }); }}
              style={[s.segItem, compact && s.segItemCompact]}>
              <T v={compact ? 'caption' : 'footnote'} color={on ? c.fg : c.fg2} style={on && { fontFamily: type.headline.fontFamily }}>{label}</T>
            </Pressable>
          );
        })}
      </View>
    </GestureDetector>
  );
}

export function FieldLabel({ children }: { children: string }) {
  const c = useColors();
  return <T v="footnote" color={c.fg2}>{children}</T>;
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  const k = useSettings().settings.textScale;
  return (
    <View style={{ gap: 6 }}>
      <FieldLabel>{label}</FieldLabel>
      {/* The box is a View: Android resets a TextInput's padding when its background changes.
          Caller style is merged, never replaces ours: replacing it once left the text black on a dark screen. */}
      <View style={[s.inputBox, { backgroundColor: c.fill, borderColor: c.edge }]}>
        <TextInput accessibilityLabel={label} placeholderTextColor={c.fg3} selectionColor={c.red2} cursorColor={c.red2} {...props}
          style={[s.input, scaled(type.body, k), { color: c.fg }, style]} />
      </View>
    </View>
  );
}

/** First load: spinner. Failure: the error and a Retry button (instead of a silently blank screen). */
export function LoadState({ loading, error, hasData, onRetry }: {
  loading: boolean; error: string | null; hasData: boolean; onRetry: () => void;
}) {
  const c = useColors();
  if (error) {
    return (
      <View style={{ gap: 8 }}>
        <Notice tone="error" text={error} testID="load-error" />
        <Button kind="plain" title="Retry" testID="load-retry" busy={loading} onPress={onRetry} />
      </View>
    );
  }
  return loading && !hasData ? <ActivityIndicator testID="loading" size="large" color={c.red2} style={{ marginTop: 48 }} /> : null;
}

/** info = quiet glass · error = warm crimson tint (never an alarm). */
export function Notice({ text, tone = 'info', testID }: { text: string; tone?: 'info' | 'error'; testID?: string }) {
  const c = useColors();
  const err = tone === 'error';
  return (
    <View testID={testID} style={[s.notice, err ? { backgroundColor: 'rgba(150,26,40,0.18)', borderColor: 'rgba(255,120,120,0.14)' }
      : { backgroundColor: c.card, borderColor: c.sep }]}>
      <T v="footnote" color={err ? c.fg : c.fg2}>{text}</T>
    </View>
  );
}

export function Disclaimer({ text }: { text?: string }) {
  return <Notice text={text ?? 'MedBuddy supports your decisions and does not replace advice. Do not start, stop or change a medicine on your own. Ask your doctor or pharmacist.'} />;
}

/** Round icon in the medicine's place for things that are not a medicine (Settings rows, journal events). */
export function IconBubble({ icon, color }: { icon: IconName; color?: string }) {
  const c = useColors();
  return (
    <View style={[s.bubble, { backgroundColor: c.fill, borderColor: c.sep }]}>
      <Icon name={icon} size={18} color={color ?? c.fg2} />
    </View>
  );
}

const s = StyleSheet.create({
  navTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 40 },
  round: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  groupLabel: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space.sm, marginHorizontal: 2 },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: space.lg, gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12, minHeight: 56 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: radius.pill, paddingHorizontal: 9, minHeight: 24, paddingVertical: 2, alignSelf: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  button: { borderRadius: radius.button, paddingHorizontal: space.xl, minHeight: 50, flexDirection: 'row', gap: space.sm,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  buttonSmall: { minHeight: 36, paddingHorizontal: 14, gap: 4, borderRadius: 12 },
  chip: { borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: space.lg, minHeight: 40, flexDirection: 'row', gap: 6,
    alignItems: 'center', justifyContent: 'center' },
  chipSmall: { paddingHorizontal: 8, minHeight: 32 },
  seg: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.pill, borderWidth: 1 },
  segCompact: { alignSelf: 'flex-start', padding: 3, gap: 2 },
  segBlock: { position: 'absolute', left: 0, borderRadius: radius.pill },
  segItem: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 34, borderRadius: radius.pill },
  segItemCompact: { flex: 0, paddingHorizontal: 12, minHeight: 28 },
  inputBox: { borderRadius: radius.md, borderWidth: 1 },
  input: { paddingHorizontal: 14, paddingVertical: space.md, minHeight: 50 },
  notice: { borderRadius: radius.lg, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 16 },
  bubble: { width: 40, height: 40, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
