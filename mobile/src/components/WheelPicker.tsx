import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Modal, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSettings } from '@/lib/settings';
import { radius, type, useColors } from '@/lib/theme';

import { Button, T } from './ui';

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
  const fade = c.sheet;
  return (
    <View style={{ flex: col.flex ?? 1, gap: 6 }}>
      <Text style={[st.colLabel, { color: c.fg2 }]}>{col.label}</Text>
      <View style={{ height: ITEM * ROWS }}>
        <View pointerEvents="none" style={[st.band, { backgroundColor: c.fill2 }]} />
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
                <Text style={[on ? type.monoBig : type.mono, { color: on ? c.fg : c.fg3, fontSize: on ? 22 : 17, lineHeight: 28 }]}>{o.label}</Text>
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

function Sheet({ title, note, columns, value, onCancel, onDone, onClear, testID }: SheetProps) {
  const c = useColors();
  const bottom = useSafeAreaInsets().bottom;
  const [sel, setSel] = useState(value);
  return (
    <View testID={testID} style={[st.sheet, { backgroundColor: c.sheet, borderColor: c.edge, paddingBottom: bottom + 14 }]}>
      <View style={[st.grabber, { backgroundColor: c.edge }]} />
      <View style={st.bar}>
        <Pressable testID={`${testID}-cancel`} accessibilityRole="button" hitSlop={10} onPress={onCancel}
          style={[st.pillBtn, { backgroundColor: c.fill }]}>
          <T v="headline" style={{ fontSize: 14 }}>Cancel</T>
        </Pressable>
        <T v="headline" accessibilityRole="header">{title}</T>
        <Button small title="Done" testID={`${testID}-done`} onPress={() => onDone(sel)} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {columns.map((col, i) => (
          <Wheel key={col.key} col={col} value={sel[i]} testID={`${testID}-${col.key}`}
            onChange={(v) => setSel((s) => s.map((x, j) => (j === i ? v : x)))} />
        ))}
      </View>
      {note ? <T v="footnote" color={c.fg2}>{note}</T> : null}
      {onClear ? (
        <Pressable testID={`${testID}-clear`} accessibilityRole="button" onPress={onClear} style={st.clear}>
          <T color={c.red2}>Clear</T>
        </Pressable>
      ) : null}
    </View>
  );
}

export const pad2 = (n: number) => String(n).padStart(2, '0');
export const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const st = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(5,2,2,0.6)' },
  sheet: { borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 8, gap: 14 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  pillBtn: { borderRadius: 999, paddingHorizontal: 16, minHeight: 36, justifyContent: 'center' },
  colLabel: { ...type.caption, textAlign: 'center' },
  band: { position: 'absolute', left: 0, right: 0, top: ITEM * Math.floor(ROWS / 2), height: ITEM, borderRadius: radius.sm },
  item: { height: ITEM, alignItems: 'center', justifyContent: 'center' },
  fade: { position: 'absolute', left: 0, right: 0, height: ITEM * 1.6 },
  clear: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
});
