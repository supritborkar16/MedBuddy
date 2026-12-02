import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useState } from 'react';
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View,
  ViewStyle,
} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/lib/theme';

export type IconName = keyof typeof Ionicons.glyphMap;

/** Load data when the screen gains focus; pull-to-refresh reloads. */
export function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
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

/** Tab screens pass `title` (large title, no nav header); stack screens get the nav header instead. */
export function Screen({ title, children, loading, onRefresh, testID }: {
  title?: string; children: ReactNode; loading?: boolean; onRefresh?: () => void; testID?: string;
}) {
  const c = useColors();
  const top = useSafeAreaInsets().top;
  return (
    <ScrollView
      testID={testID}
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: title ? top + 8 : 16, paddingBottom: 40, gap: 8 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!loading} onRefresh={onRefresh} /> : undefined}>
      {title ? <Text accessibilityRole="header" style={[s.largeTitle, { color: c.fg }]}>{title}</Text> : null}
      {children}
    </ScrollView>
  );
}

export function GroupLabel({ children, right }: { children: string; right?: ReactNode }) {
  const c = useColors();
  return (
    <View style={s.groupLabel}>
      <Text style={[s.groupText, { color: c.fg }]}>{children}</Text>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress, testID, label }: {
  children: ReactNode; style?: ViewStyle; onPress?: () => void; testID?: string; label?: string;
}) {
  const c = useColors();
  const body = [s.card, { backgroundColor: c.card }, style];
  return onPress ? (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [...body, pressed && { opacity: 0.7 }]}>{children}</Pressable>
  ) : <View testID={testID} style={body}>{children}</View>;
}

export function Row({ title, sub, left, right, onPress, testID, last, label }: {
  title: string; sub?: string | null; left?: ReactNode; right?: ReactNode; onPress?: () => void; testID?: string;
  last?: boolean; label?: string;
}) {
  const c = useColors();
  const inner = (
    <View style={[s.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.sep }]}>
      {left}
      <View style={{ flex: 1 }}>
        <Text style={[s.rowTitle, { color: c.fg }]}>{title}</Text>
        {sub ? <Text style={[s.rowSub, { color: c.fg2 }]}>{sub}</Text> : null}
      </View>
      {right}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={c.fg3} /> : null}
    </View>
  );
  return onPress ? (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label ?? title} onPress={onPress}
      style={({ pressed }) => pressed && { opacity: 0.6 }}>{inner}</Pressable>
  ) : <View testID={testID}>{inner}</View>;
}

export function CardHeader({ icon, color, title, right }: { icon: IconName; color: string; title: string; right?: string }) {
  const c = useColors();
  return (
    <View style={s.cardHeader}>
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[s.cardHeaderText, { color }]}>{title}</Text>
      {right ? <Text style={{ color: c.fg2, fontSize: 14 }}>{right}</Text> : null}
    </View>
  );
}

export function Big({ value, unit, color }: { value: string | number; unit?: string; color?: string }) {
  const c = useColors();
  return (
    <Text style={{ color: color ?? c.fg }}>
      <Text style={s.big}>{value}</Text>
      {unit ? <Text style={[s.bigUnit, { color: c.fg2 }]}> {unit}</Text> : null}
    </Text>
  );
}

export function Pill({ text, color, soft }: { text: string; color: string; soft?: string }) {
  return (
    <View style={[s.pill, { backgroundColor: soft ?? color + '22' }]}>
      <Text style={{ color, fontSize: 12, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

export function Button({ title, onPress, testID, kind = 'primary', disabled, busy }: {
  title: string; onPress: () => void; testID?: string; kind?: 'primary' | 'plain' | 'danger'; disabled?: boolean; busy?: boolean;
}) {
  const c = useColors();
  const bg = kind === 'primary' ? c.med : 'transparent';
  const fg = kind === 'primary' ? '#fff' : kind === 'danger' ? c.red : c.blue;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={title}
      accessibilityState={{ disabled: !!(disabled || busy) }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [s.button, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
        kind !== 'primary' && { backgroundColor: c.card }]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: c.fg2, fontSize: 13 }}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.fg3}
        style={[s.input, { backgroundColor: c.card, color: c.fg }]} {...props} />
    </View>
  );
}

export function Notice({ text, tone = 'info', testID }: { text: string; tone?: 'info' | 'error'; testID?: string }) {
  const c = useColors();
  return (
    <View testID={testID} style={[s.notice, { backgroundColor: tone === 'error' ? c.redSoft : c.fill }]}>
      <Text style={{ color: tone === 'error' ? c.red : c.fg2, fontSize: 14, lineHeight: 20 }}>{text}</Text>
    </View>
  );
}

export function Disclaimer({ text }: { text?: string }) {
  return <Notice text={text ?? 'MedBuddy supports your decisions and does not replace advice. Do not start, stop or change a medicine on your own. Consult your doctor or pharmacist.'} />;
}

export function IconBubble({ icon, color, soft }: { icon: IconName; color: string; soft: string }) {
  return (
    <View style={[s.bubble, { backgroundColor: soft }]}>
      <Ionicons name={icon} size={18} color={color} />
    </View>
  );
}

const s = StyleSheet.create({
  largeTitle: { fontSize: 34, fontWeight: '700', letterSpacing: 0.3, marginTop: 8, marginBottom: 4 },
  groupLabel: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 16, marginBottom: 2 },
  groupText: { fontSize: 22, fontWeight: '700' },
  card: { borderRadius: 12, padding: 16, gap: 8 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardHeaderText: { fontSize: 15, fontWeight: '600', flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 48 },
  rowTitle: { fontSize: 17 },
  rowSub: { fontSize: 14, marginTop: 2 },
  big: { fontSize: 34, fontWeight: '700', fontVariant: ['tabular-nums'] },
  bigUnit: { fontSize: 15, fontWeight: '600' },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  button: { borderRadius: 12, paddingVertical: 15, alignItems: 'center', minHeight: 50, justifyContent: 'center' },
  buttonText: { fontSize: 17, fontWeight: '600' },
  input: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 17 },
  notice: { borderRadius: 12, padding: 14 },
  bubble: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
