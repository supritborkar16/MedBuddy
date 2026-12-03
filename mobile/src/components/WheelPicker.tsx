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
// One preview card for every picker: a soft mood tint + emoji (time of day, or the season of the month), the value,
// and for expiry a status pill that keeps the meaning colours (green / amber / red). Tints are decorative, pickers only.

type Mood = { label: string; emoji: string; tint: [string, string] };

const PERIODS: (Mood & { from: number })[] = [
  { from: 0, label: 'Night', emoji: '🌙', tint: ['rgba(110,120,255,0.30)', 'rgba(60,50,140,0.10)'] },
  { from: 5, label: 'Morning', emoji: '🌅', tint: ['rgba(255,170,90,0.32)', 'rgba(255,120,140,0.10)'] },
  { from: 12, label: 'Afternoon', emoji: '☀️', tint: ['rgba(255,200,60,0.34)', 'rgba(255,150,40,0.10)'] },
  { from: 17, label: 'Evening', emoji: '🌇', tint: ['rgba(255,120,90,0.32)', 'rgba(170,90,200,0.12)'] },
  { from: 21, label: 'Night', emoji: '🌙', tint: ['rgba(110,120,255,0.30)', 'rgba(60,50,140,0.10)'] },
];

/** India's seasons (IMD): winter Dec–Feb, summer Mar–May, monsoon Jun–Sep, post-monsoon Oct–Nov. */
function season(month: number): Mood {
  if (month === 12 || month <= 2) return { label: 'Winter', emoji: '❄️', tint: ['rgba(140,190,255,0.32)', 'rgba(200,220,255,0.10)'] };
  if (month <= 5) return { label: 'Summer', emoji: '🌞', tint: ['rgba(255,190,60,0.34)', 'rgba(255,120,60,0.10)'] };
  if (month <= 9) return { label: 'Monsoon', emoji: '🌧️', tint: ['rgba(70,170,160,0.32)', 'rgba(90,130,200,0.12)'] };
  return { label: 'Post-monsoon', emoji: '🍂', tint: ['rgba(230,140,60,0.32)', 'rgba(180,110,70,0.10)'] };
}

function Preview({ testID, mood, big, unit, sub, status, label }: {
  testID: string; mood: Mood; big: string; unit?: string; sub: string; label?: string;
  status?: { text: string; color: string; soft: string };
}) {
  const c = useColors();
  return (
    <LinearGradient testID={testID} accessibilityLabel={label} colors={mood.tint} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={[st.preview, { backgroundColor: c.fill }]}>
      <View style={[st.emoji, { backgroundColor: c.card }]}><Text style={{ fontSize: 28 }}>{mood.emoji}</Text></View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="stat" style={{ fontSize: 30, lineHeight: 36 }}>{big}{unit ? <T v="subhead" color={c.fg2}> {unit}</T> : null}</T>
        <T v="footnote" color={c.fg2} style={{ fontWeight: '500' }}>{sub}</T>
        {status ? (
          <View style={[st.status, { backgroundColor: status.soft }]}>
            <T v="caption" color={status.color}>{status.text}</T>
          </View>
        ) : null}
      </View>
    </LinearGradient>
  );
}

/** "9:00 AM · Morning dose" on a sunrise tint; night gets the moon. */
export function TimePreview({ hh, mm, kind = 'dose' }: { hh: string; mm: string; kind?: string }) {
  const h = Number(hh);
  const p = [...PERIODS].reverse().find((x) => h >= x.from)!;
  const h12 = `${((h + 11) % 12) + 1}:${mm}`;
  return <Preview testID="time-preview" mood={p} big={h12} unit={h < 12 ? 'AM' : 'PM'} sub={`${p.label} ${kind}`}
    label={`${h12} ${h < 12 ? 'AM' : 'PM'}, ${p.label}`} />;
}

/** Season of the expiry month for personality; the status pill (green / amber within 30 days / red past) carries meaning. */
export function ExpiryPreview({ y, m, d }: { y: string; m: string; d: string }) {
  const c = useColors();
  const day = d ? Math.min(Number(d), lastDayOfMonth(Number(y), Number(m))) : lastDayOfMonth(Number(y), Number(m));
  const end = new Date(Number(y), Number(m) - 1, day);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((end.getTime() - today.getTime()) / 86400000);
  const months = Math.floor(days / 30.44);
  const status = days < 0 ? { text: 'Already past this date · ask your pharmacist', color: c.red, soft: c.redSoft }
    : days <= 30 ? { text: days === 0 ? 'Expires today' : `Expires in ${days} day${days === 1 ? '' : 's'}`, color: c.orange, soft: c.orangeSoft }
      : { text: months >= 12 ? `Good for ${Math.floor(months / 12)} yr${months >= 24 ? 's' : ''}${months % 12 ? ` ${months % 12} mo` : ''}`
        : `Good for ${months} month${months === 1 ? '' : 's'}`, color: c.green, soft: c.greenSoft };
  const s = season(Number(m));
  return <Preview testID="expiry-preview" mood={s} big={`${d ? `${Number(d)} ` : ''}${MONTHS[Number(m) - 1]} ${y}`}
    sub={`${s.label}${d ? '' : ' · end of month'}`} status={status} />;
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
  preview: { borderRadius: radius.lg, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14, overflow: 'hidden' },
  emoji: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', boxShadow: '0 3px 8px -3px rgba(42,29,24,0.35)' },
  status: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, marginTop: 4 },
});
