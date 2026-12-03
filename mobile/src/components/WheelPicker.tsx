import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { ComponentRef, ReactNode, useEffect, useRef, useState } from 'react';
import { Modal, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSettings } from '@/lib/settings';
import { MONTHS, lastDayOfMonth, radius, type, useColors } from '@/lib/theme';

import { Badge, IconName, T } from './ui';

export type WheelOption = { label: string; value: string };
export type WheelColumn = { key: string; label: string; options: WheelOption[]; flex?: number };

const ITEM = 44;
const ROWS = 5; // visible rows; the middle one is the selection

/** One scroll wheel (like the iOS clock): ticks as each row passes the middle. Rows can also be tapped (screen
 * readers and tests use that). */
function Wheel({ col, value, onChange, testID }: {
  col: WheelColumn; value: string; onChange: (v: string) => void; testID: string;
}) {
  const c = useColors();
  const { settings } = useSettings();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const index = Math.max(0, col.options.findIndex((o) => o.value === value));
  const last = useRef(index);
  useEffect(() => {
    const t = setTimeout(() => ref.current?.scrollTo({ y: index * ITEM, animated: false }), 0);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only position on open; later moves come from the user
  }, []);
  const at = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    Math.min(col.options.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.y / ITEM)));
  const pick = (i: number) => {
    if (i === last.current) return;
    last.current = i;
    if (settings.haptics) Haptics.selectionAsync().catch(() => {});
    onChange(col.options[i].value);
  };
  const fade = c.card;
  return (
    <View style={{ flex: col.flex ?? 1, gap: 6 }}>
      <Text style={[st.colLabel, { color: c.fg2 }]}>{col.label}</Text>
      <View style={{ height: ITEM * ROWS }}>
        <View pointerEvents="none" style={[st.band, { backgroundColor: c.fill, borderColor: c.edge }]} />
        <ScrollView ref={ref} testID={testID} nestedScrollEnabled showsVerticalScrollIndicator={false}
          snapToInterval={ITEM} decelerationRate="fast" scrollEventThrottle={16}
          onScroll={(e) => pick(at(e))} onMomentumScrollEnd={(e) => pick(at(e))} onScrollEndDrag={(e) => pick(at(e))}
          contentContainerStyle={{ paddingVertical: ITEM * Math.floor(ROWS / 2) }}>
          {col.options.map((o, i) => {
            const on = o.value === value;
            return (
              <Pressable key={o.value} testID={`${testID}-${o.value || 'none'}`} accessibilityRole="button"
                accessibilityState={{ selected: on }} accessibilityLabel={`${col.label} ${o.label}`}
                onPress={() => { ref.current?.scrollTo({ y: i * ITEM, animated: true }); pick(i); }}
                style={st.item}>
                <Text style={{ color: on ? c.fg : c.fg2, fontSize: on ? 24 : 18, fontWeight: on ? '700' : '400',
                  fontVariant: ['tabular-nums'] }}>{o.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {/* Rows fade out towards the edges, like a drum turning away. */}
        <LinearGradient pointerEvents="none" colors={[fade, fade + '00']} style={[st.fade, { top: 0 }]} />
        <LinearGradient pointerEvents="none" colors={[fade + '00', fade]} style={[st.fade, { bottom: 0 }]} />
      </View>
    </View>
  );
}

type SheetProps = {
  visible: boolean; title: string; note?: string; columns: WheelColumn[]; value: string[];
  onCancel: () => void; onDone: (v: string[]) => void; onClear?: () => void; testID: string;
  /** Colour of the title badge (selection and Done stay ink, like every other control). */
  accent?: string; icon?: IconName;
  /** Live card above the wheels that shows what the current selection means. */
  preview?: (sel: string[]) => ReactNode;
};

/** Bottom sheet with one wheel per column. `value` holds one value per column, in column order. */
export function PickerSheet(props: SheetProps) {
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onCancel} statusBarTranslucent>
      <Pressable style={st.scrim} onPress={props.onCancel} accessibilityLabel="Close" />
      {/* Mounted only while open, so each opening starts from the current value. */}
      {props.visible ? <Sheet {...props} /> : null}
    </Modal>
  );
}

function Sheet({ title, note, columns, value, onCancel, onDone, onClear, testID, accent, icon, preview }: SheetProps) {
  const c = useColors();
  const tint = accent ?? c.accent;
  const bottom = useSafeAreaInsets().bottom;
  const [sel, setSel] = useState(value);
  return (
    <View testID={testID} style={[st.sheet, { backgroundColor: c.card, paddingBottom: bottom + 14 }]}>
      <View style={[st.grabber, { backgroundColor: c.fg3 }]} />
      <View style={st.bar}>
        <Pressable testID={`${testID}-cancel`} accessibilityRole="button" hitSlop={10} onPress={onCancel}
          style={[st.pillBtn, { backgroundColor: c.fill }]}>
          <T v="subhead">Cancel</T>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {icon ? <Badge icon={icon} color={tint} size={26} /> : null}
          <T v="headline">{title}</T>
        </View>
        <Pressable testID={`${testID}-done`} accessibilityRole="button" hitSlop={10} onPress={() => onDone(sel)}
          style={[st.pillBtn, { backgroundColor: c.accent }]}>
          <T v="subhead" color={c.onAccent}>Done</T>
        </Pressable>
      </View>
      {preview ? preview(sel) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {columns.map((col, i) => (
          <Wheel key={col.key} col={col} value={sel[i]} testID={`${testID}-${col.key}`}
            onChange={(v) => setSel((s) => s.map((x, j) => (j === i ? v : x)))} />
        ))}
      </View>
      {note ? <T v="footnote" color={c.fg2}>{note}</T> : null}
      {onClear ? (
        <Pressable testID={`${testID}-clear`} accessibilityRole="button" onPress={onClear} style={st.clear}>
          <T color={c.red}>Clear</T>
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------- previews ----------

const PERIODS: { from: number; label: string; icon: IconName }[] = [
  { from: 0, label: 'Night', icon: 'moon' },
  { from: 5, label: 'Morning', icon: 'partly-sunny' },
  { from: 12, label: 'Afternoon', icon: 'sunny' },
  { from: 17, label: 'Evening', icon: 'cloudy-night' },
  { from: 21, label: 'Night', icon: 'moon' },
];

function Preview({ testID, icon, color, big, unit, sub, label }: {
  testID: string; icon: IconName; color: string; big: string; unit?: string; sub: string; label?: string;
}) {
  const c = useColors();
  return (
    <View testID={testID} accessibilityLabel={label} style={[st.preview, { backgroundColor: c.fill }]}>
      <Badge icon={icon} color={color} size={44} />
      <View style={{ flex: 1 }}>
        <T v="stat" style={{ fontSize: 30, lineHeight: 36 }}>{big}{unit ? <T v="subhead" color={c.fg2}> {unit}</T> : null}</T>
        <T v="footnote" color={c.fg2}>{sub}</T>
      </View>
    </View>
  );
}

/** What the chosen time means: "9:00 AM · Morning dose". */
export function TimePreview({ hh, mm, kind = 'dose' }: { hh: string; mm: string; kind?: string }) {
  const c = useColors();
  const h = Number(hh);
  const p = [...PERIODS].reverse().find((x) => h >= x.from)!;
  const h12 = `${((h + 11) % 12) + 1}:${mm}`;
  return <Preview testID="time-preview" icon={p.icon} color={c.dark ? '#E9E6E1' : '#1F1A17'} big={h12} unit={h < 12 ? 'AM' : 'PM'}
    sub={`${p.label} ${kind}`} label={`${h12} ${h < 12 ? 'AM' : 'PM'}, ${p.label}`} />;
}

/** Green when there is time left, amber within 30 days (the server's "expires soon"), red once past. */
export function ExpiryPreview({ y, m, d }: { y: string; m: string; d: string }) {
  const c = useColors();
  const day = d ? Math.min(Number(d), lastDayOfMonth(Number(y), Number(m))) : lastDayOfMonth(Number(y), Number(m));
  const end = new Date(Number(y), Number(m) - 1, day);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((end.getTime() - today.getTime()) / 86400000);
  const months = Math.floor(days / 30.44);
  const [color, icon, sub]: [string, IconName, string] =
    days < 0 ? [c.red, 'alert-circle', 'Already past this date · ask your pharmacist']
      : days <= 30 ? [c.orange, 'hourglass', days === 0 ? 'Expires today' : `Expires in ${days} day${days === 1 ? '' : 's'}`]
        : [c.green, 'circle-check',
          months >= 12 ? `Good for ${Math.floor(months / 12)} yr${months >= 24 ? 's' : ''}${months % 12 ? ` ${months % 12} mo` : ''}`
            : `Good for ${months} month${months === 1 ? '' : 's'}`];
  return <Preview testID="expiry-preview" icon={icon} color={color} big={`${d ? `${Number(d)} ` : ''}${MONTHS[Number(m) - 1]} ${y}`}
    sub={`${d ? '' : 'End of month · '}${sub}`} />;
}

export const pad2 = (n: number) => String(n).padStart(2, '0');
export const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const st = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 8, gap: 14 },
  grabber: { alignSelf: 'center', width: 38, height: 5, borderRadius: 3, opacity: 0.6 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  pillBtn: { borderRadius: 999, paddingHorizontal: 16, minHeight: 36, justifyContent: 'center' },
  colLabel: { ...type.eyebrow, fontSize: 11, textAlign: 'center' },
  band: { position: 'absolute', left: 0, right: 0, top: ITEM * Math.floor(ROWS / 2), height: ITEM, borderRadius: radius.md, borderWidth: 0.5 },
  item: { height: ITEM, alignItems: 'center', justifyContent: 'center' },
  fade: { position: 'absolute', left: 0, right: 0, height: ITEM * 1.6 },
  clear: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  preview: { borderRadius: radius.lg, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
});
