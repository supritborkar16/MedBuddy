import { router, useFocusEffect } from 'expo-router';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AlarmClock, Archive, Bell, Calendar, CalendarClock, CalendarDays, ChartColumn, Check, ChevronLeft, ChevronRight,
  CircleAlert, CircleCheck, CircleHelp, CircleX, Clock, CloudMoon, CloudSun, FileText, FlaskConical, Hand, Heart,
  Hourglass, Info, Layers, Library, LifeBuoy, Moon, Package, PenLine, Pill as PillGlyph, Play, Plus, Search, Server,
  Share, Shield, ShieldAlert, ShieldCheck, Smartphone, Square, SquareCheck, Stethoscope, Store, Sun, Trash2, TriangleAlert, User, X,
} from 'lucide-react-native';
import { ComponentRef, ReactNode, useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput,
  TextInputProps, TextProps, View, ViewStyle,
} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useGlass } from '@/components/GlassTabBar';
import { initials, useSettings } from '@/lib/settings';
import { darken, elevation, lighten, radius, space, type, useColors } from '@/lib/theme';

/** Every icon in the app (Lucide line art, design/medbuddy-style.md "Icons"). Add new ones here, nowhere else. */
const ICONS = {
  'add': Plus, 'add-circle': Plus, 'alarm': AlarmClock, 'alert-circle': CircleAlert, 'archive': Archive,
  'batch-alert': ShieldAlert, 'calendar': CalendarDays, 'calendar-outline': Calendar, 'checkbox': SquareCheck,
  'checkmark': Check, 'chevron-back': ChevronLeft, 'chevron-forward': ChevronRight, 'circle-check': CircleCheck,
  'circle-x': CircleX, 'close': X, 'cloudy-night': CloudMoon, 'cube': Package, 'document-text': FileText, 'duplicate': Layers,
  'expiry': CalendarClock, 'flask': FlaskConical, 'hand-left': Hand, 'heart': Heart, 'help-buoy': LifeBuoy,
  'hourglass': Hourglass, 'information-circle': Info, 'library': Library, 'medical': PillGlyph, 'medkit': Stethoscope,
  'moon': Moon, 'notifications': Bell, 'partly-sunny': CloudSun, 'pen': PenLine, 'person': User,
  'phone-portrait': Smartphone, 'pill': PillGlyph, 'play': Play, 'search': Search, 'server': Server,
  'share-outline': Share, 'shield': Shield, 'shield-checkmark': ShieldCheck, 'square-outline': Square,
  'stats-chart': ChartColumn, 'stop-circle': Square, 'storefront': Store, 'sunny': Sun, 'time': Clock,
  'time-outline': Clock, 'trash': Trash2, 'unknown': CircleHelp, 'warning': TriangleAlert,
} as const;
export type IconName = keyof typeof ICONS;

/** Inline line glyph: stroke 1.75 (2 at 16 px). */
export function Icon({ name, size = 20, color, strokeWidth }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  const G = ICONS[name];
  return <G size={size} color={color} strokeWidth={strokeWidth ?? (size <= 16 ? 2 : 1.75)} />;
}

/** Text in the type scale, so sizes never drift. */
export function T({ v = 'body', color, style, ...p }: TextProps & { v?: keyof typeof type; color?: string }) {
  const c = useColors();
  return <Text {...p} style={[type[v], { color: color ?? c.fg }, style]} />;
}

/** Glossy badge: the tab icons' material scaled down (gradient tile, top shine, white glyph). Pass a #RRGGBB colour;
 * '#FFFFFF' gives the white capsule badge with an ink glyph. */
export function Badge({ icon, color, size = 36, round }: { icon: IconName; color: string; size?: number; round?: boolean }) {
  const white = color.toUpperCase() === '#FFFFFF';
  const r = round ? size / 2 : radius.badge;
  return (
    <View style={{ width: size, height: size, borderRadius: r,
      boxShadow: `0 3px 8px -3px ${white ? 'rgba(42,29,24,0.35)' : `${color}B3`}` }}>
      <LinearGradient colors={white ? ['#FFFFFF', '#F1EEEA', '#CFC9C2'] : [lighten(color, 0.45), color, darken(color, 0.28)]}
        locations={[0, 0.52, 1]} start={{ x: 0.15, y: 0 }} end={{ x: 0.85, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: r }]} />
      <LinearGradient colors={['rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']}
        style={{ position: 'absolute', left: size * 0.12, right: size * 0.12, top: size * 0.05, height: size * 0.42, borderRadius: size }} />
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        <Icon name={icon} size={Math.round(size * 0.5)} color={white ? '#1F1A17' : '#FFFFFF'} strokeWidth={2.1} />
      </View>
    </View>
  );
}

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

/** Every screen: own nav row ("‹ Back" + optional right action), large title, scrolling body.
 * KeyboardAvoidingView shrinks the scroll area above the keyboard, so every field can be scrolled into view
 * (Android draws edge-to-edge and no longer resizes the window for the keyboard). */
export function Screen({ title, eyebrow, back, right, children, loading, onRefresh, testID, footer, bottomSpace = 40 }: {
  title?: string; eyebrow?: string; back?: string; right?: ReactNode; children: ReactNode; loading?: boolean;
  onRefresh?: () => void; testID?: string; footer?: ReactNode; bottomSpace?: number;
}) {
  const c = useColors();
  const top = useSafeAreaInsets().top;
  const glass = useGlass(); // set inside the tab navigator: leave room for the floating bar and let it blur this screen
  const target = useRef<ComponentRef<typeof View>>(null);
  useFocusEffect(useCallback(() => { glass?.setTarget(target); }, [glass]));
  const bottom = bottomSpace + (glass?.inset ?? 0);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg }}>
      {/* paddingTop here, not in the scroll content: content clips below the status bar instead of sliding under it. */}
      <BlurTargetView ref={target} style={{ flex: 1, backgroundColor: c.bg, paddingTop: top }}>
      <ScrollView
        testID={testID}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: space.lg, paddingTop: space.xs, paddingBottom: bottom, gap: space.sm }}
        keyboardShouldPersistTaps="handled"
        // No bounce or glow: content that fits stays put. iOS pull-to-refresh needs the bounce, so keep it there.
        overScrollMode="never" bounces={!!onRefresh}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!loading} onRefresh={onRefresh} tintColor={c.fg2} colors={[c.fg]} /> : undefined}>
        {(back || right || eyebrow) ? (
          <View style={s.navTop}>
            {back ? (
              <Pressable testID="nav-back" accessibilityRole="button" accessibilityLabel={`Back to ${back}`} hitSlop={12}
                onPress={() => router.back()} style={({ pressed }) => [s.back, pressed && { opacity: 0.5 }]}>
                <Icon name="chevron-back" size={24} color={c.fg} />
                <T>{back}</T>
              </Pressable>
            ) : eyebrow ? <T v="eyebrow" color={c.fg2}>{eyebrow}</T> : <View />}
            {right}
          </View>
        ) : null}
        {title ? <T v="largeTitle" accessibilityRole="header" style={s.largeTitle}>{title}</T> : null}
        {children}
      </ScrollView>
      </BlurTargetView>
      {footer}
    </KeyboardAvoidingView>
  );
}

/** Small uppercase eyebrow above a group ("CONTAINS", "HEALTH JOURNAL"). */
export function GroupLabel({ children, right }: { children: string; right?: ReactNode }) {
  const c = useColors();
  return (
    <View style={s.groupLabel}>
      <T v="eyebrow" color={c.fg2}>{children}</T>
      {right}
    </View>
  );
}

/** Bold section heading (Summary's "Schedule", "Pinned"). */
export function SectionHead({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={s.sectHead}>
      <T v="title2" accessibilityRole="header">{children}</T>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress, testID, label }: {
  children: ReactNode; style?: ViewStyle; onPress?: () => void; testID?: string; label?: string;
}) {
  const c = useColors();
  const body = [s.card, { backgroundColor: c.card }, elevation(c), style];
  return onPress ? (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [...body, pressed && { opacity: 0.75 }]}>{children}</Pressable>
  ) : <View testID={testID} style={body}>{children}</View>;
}

export function Row({ title, sub, left, right, onPress, testID, last, label, tint }: {
  title: string; sub?: string | null; left?: ReactNode; right?: ReactNode; onPress?: () => void; testID?: string;
  last?: boolean; label?: string; tint?: string;
}) {
  const c = useColors();
  const inner = (
    <View style={[s.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.sep }]}>
      {left}
      <View style={{ flex: 1 }}>
        <T color={tint}>{title}</T>
        {sub ? <T v="footnote" color={c.fg2} style={{ marginTop: 1 }}>{sub}</T> : null}
      </View>
      {right}
      {onPress ? <Icon name="chevron-forward" size={18} color={c.fg3} /> : null}
    </View>
  );
  return onPress ? (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label ?? title} onPress={onPress}
      style={({ pressed }) => pressed && { opacity: 0.6 }}>{inner}</Pressable>
  ) : <View testID={testID}>{inner}</View>;
}

/** Eyebrow line at the top of a card: 16 px glyph + label in the card's meaning colour, muted note, chevron. */
export function CardHeader({ icon, color, title, right, chevron }: {
  icon: IconName; color: string; title: string; right?: string; chevron?: boolean;
}) {
  const c = useColors();
  return (
    <View style={s.cardHeader}>
      <Icon name={icon} size={16} color={color} />
      <T v="eyebrow" color={color} style={{ flex: 1 }}>{title}</T>
      {right ? <T v="footnote" color={c.fg2}>{right}</T> : null}
      {chevron ? <Icon name="chevron-forward" size={16} color={c.fg3} /> : null}
    </View>
  );
}

export function Big({ value, unit, color }: { value: string | number; unit?: string; color?: string }) {
  const c = useColors();
  return (
    <T v="stat" color={color}>
      {value}
      {unit ? <T v="subhead" color={c.fg2}> {unit}</T> : null}
    </T>
  );
}

export function Pill({ text, color, soft }: { text: string; color: string; soft?: string }) {
  return (
    <View style={[s.pill, { backgroundColor: soft ?? `${color}22` }]}>
      <T v="caption" color={color}>{text}</T>
    </View>
  );
}

/** primary = ink pill (one per screen) · plain = tonal pill · danger = tonal pill, red text ·
 * destructive = filled red pill (only for the confirm button of an irreversible action). */
export function Button({ title, onPress, testID, kind = 'primary', disabled, busy, icon }: {
  title: string; onPress: () => void; testID?: string; kind?: 'primary' | 'plain' | 'danger' | 'destructive'; disabled?: boolean;
  busy?: boolean; icon?: IconName;
}) {
  const c = useColors();
  const primary = kind === 'primary';
  const bg = primary ? c.accent : kind === 'destructive' ? c.red : c.fill;
  const fg = primary ? c.onAccent : kind === 'destructive' ? '#FFFFFF' : kind === 'danger' ? c.red : c.fg;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={title}
      accessibilityState={{ disabled: !!(disabled || busy) }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [s.button, { backgroundColor: bg, opacity: disabled ? 0.35 : pressed ? 0.75 : 1 }]}>
      {busy ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Icon name={icon} size={18} color={fg} /> : null}
          {/* One centred line, never a ragged wrap. Not adjustsFontSizeToFit: on Android with a system font scale > 1 it
              cut "Add and Check Safety" to "Add and Check". Keep labels short instead. */}
          <T v="headline" color={fg} numberOfLines={1} style={{ flexShrink: 1, textAlign: 'center' }}>{title}</T>
        </>
      )}
    </Pressable>
  );
}

/** Selectable pill (times, forms, routes, filters, settings). Selected = ink. */
export function Chip({ text, on, onPress, testID, label, role = 'radio', icon, small, mono }: {
  text: string; on: boolean; onPress: () => void; testID?: string; label?: string; role?: 'radio' | 'checkbox' | 'tab';
  icon?: IconName; small?: boolean; mono?: boolean;
}) {
  const c = useColors();
  const fg = on ? c.onAccent : c.fg;
  return (
    <Pressable testID={testID} accessibilityRole={role} accessibilityState={role === 'tab' ? { selected: on } : { checked: on }}
      accessibilityLabel={label ?? text} onPress={onPress}
      style={({ pressed }) => [s.chip, small && s.chipSmall, on ? { backgroundColor: c.accent } : { backgroundColor: c.card, ...elevation(c) },
        pressed && { opacity: 0.75 }]}>
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <T v={small ? 'footnote' : 'subhead'} color={fg} style={[small && { fontWeight: '600' }, mono && { fontVariant: ['tabular-nums'] }]}>{text}</T>
    </Pressable>
  );
}

export function FieldLabel({ children }: { children: string }) {
  const c = useColors();
  return <T v="footnote" color={c.fg2} style={{ fontWeight: '500' }}>{children}</T>;
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <FieldLabel>{label}</FieldLabel>
      {/* The box is a View: Android resets a TextInput's padding when its background changes (theme switch).
          Caller style is merged, never replaces ours: replacing it left the text black on a dark screen. */}
      <View style={[s.inputBox, { backgroundColor: c.card }, elevation(c)]}>
        <TextInput accessibilityLabel={label} placeholderTextColor={c.fg3} {...props}
          style={[s.input, type.body, { color: c.fg }, style]} />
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
  return loading && !hasData ? <ActivityIndicator testID="loading" size="large" color={c.fg2} style={{ marginTop: 48 }} /> : null;
}

export function Notice({ text, tone = 'info', testID }: { text: string; tone?: 'info' | 'error'; testID?: string }) {
  const c = useColors();
  return (
    <View testID={testID} style={[s.notice, { backgroundColor: tone === 'error' ? c.redSoft : c.fill }]}>
      <T v="callout" color={tone === 'error' ? c.red : c.fg2}>{text}</T>
    </View>
  );
}

export function Disclaimer({ text }: { text?: string }) {
  return <Notice text={text ?? 'MedBuddy supports your decisions and does not replace advice. Do not start, stop or change a medicine on your own. Consult your doctor or pharmacist.'} />;
}

/** Row badge (kept under its old name for the screens that use it). */
export function IconBubble({ icon, color }: { icon: IconName; color: string; soft?: string }) {
  return <Badge icon={icon} color={color} />;
}

const s = StyleSheet.create({
  largeTitle: { marginTop: 2, marginBottom: 6 },
  navTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 40 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -6, minHeight: 40 },
  groupLabel: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: space.lg, marginBottom: 2, marginHorizontal: 4 },
  sectHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: space.lg, marginBottom: 2, marginHorizontal: 2 },
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, minHeight: 52 },
  pill: { borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 3, alignSelf: 'flex-start' },
  button: { borderRadius: radius.pill, paddingHorizontal: space.xl, minHeight: 50, flexDirection: 'row', gap: space.sm,
    alignItems: 'center', justifyContent: 'center' },
  chip: { borderRadius: radius.pill, paddingHorizontal: space.lg, minHeight: 40, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  chipSmall: { paddingHorizontal: 14, minHeight: 32 },
  inputBox: { borderRadius: radius.md },
  input: { paddingHorizontal: 14, paddingVertical: space.md, minHeight: 50 }, // same box as MedForm's select rows
  notice: { borderRadius: radius.lg, padding: 14 },
});

/** The user's avatar: initials on their chosen colour, or a person glyph before they set a name. */
export function Avatar({ size = 36 }: { size?: number }) {
  const { settings } = useSettings();
  const text = initials(settings.name);
  return (
    <LinearGradient colors={[lighten(settings.avatarColor, 0.3), settings.avatarColor]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      {text ? <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.4 }}>{text}</Text>
        : <Icon name="person" size={size * 0.5} color="#fff" />}
    </LinearGradient>
  );
}
