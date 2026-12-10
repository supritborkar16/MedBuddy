import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { ComponentRef, ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Modal, PixelRatio, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSettings } from '@/lib/settings';
import { radius, type, useColors } from '@/lib/theme';

import { Button, T } from './ui';

export type WheelOption = { label: string; value: string };
/** loop: the options repeat, so the wheel turns past the end back to the start (23 → 00), like a clock. */
export type WheelColumn = { key: string; label: string; options: WheelOption[]; flex?: number; loop?: boolean };

// A whole number of physical pixels: Android snaps in pixels, so 44dp at 2.625x (115.5 px) drifted further off each row.
const ITEM = PixelRatio.roundToNearestPixel(44);
const ROWS = 5; // visible rows; the middle one is the selection
const COPIES = 3; // a looping wheel renders the options this many times and keeps the user in the middle copy

/** One scroll wheel, like the iOS clock: rows tilt back, shrink and fade as they leave the middle, it always comes
 * to rest on a row, and it ticks as each row passes. Rows can also be tapped (screen readers and tests use that). */
function Wheel({ col, value, onChange, testID }: {
  col: WheelColumn; value: string; onChange: (v: string) => void; testID: string;
}) {
  const c = useColors();
  const { settings } = useSettings();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const n = col.options.length;
  const copies = col.loop ? COPIES : 1;
  const mid = Math.floor(copies / 2) * n; // first row of the middle copy
  const index = Math.max(0, col.options.findIndex((o) => o.value === value));
  const last = useRef(index); // last row reported to onChange
  const ticked = useRef(index); // last row that ticked; ticks run ahead of reports while the wheel spins
  const [start] = useState((mid + index) * ITEM); // where the wheel opens; fixed so later values don't move it
  const [y] = useState(() => new Animated.Value(start));
  const snapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    // A programmatic jump doesn't always reach the native onScroll event, which left every row dimmed as if off-centre.
    const t = setTimeout(() => { ref.current?.scrollTo({ y: start, animated: false }); y.setValue(start); }, 0);
    return () => { clearTimeout(t); clearTimeout(snapTimer.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only position on open; later moves come from the user
  }, []);
  const rowAt = (off: number) => Math.min(n * copies - 1, Math.max(0, Math.round(off / ITEM)));
  const tick = (r: number) => {
    const i = r % n;
    if (i === ticked.current) return;
    ticked.current = i;
    if (settings.haptics) Haptics.selectionAsync().catch(() => {});
  };
  // Report only once the wheel rests: a state update per passing row re-rendered every row and stuttered the spin.
  const pick = (r: number) => {
    tick(r);
    const i = r % n;
    if (i === last.current) return;
    last.current = i;
    onChange(col.options[i].value);
  };
  // Come to rest exactly on a row. A looping wheel then jumps (invisibly) to the same row in the middle copy.
  const settle = (off: number) => {
    clearTimeout(snapTimer.current);
    const r = rowAt(off);
    pick(r);
    if (col.loop && (r < mid || r >= mid + n)) ref.current?.scrollTo({ y: (mid + (r % n)) * ITEM, animated: false });
    else if (Math.abs(off - r * ITEM) > 0.5) ref.current?.scrollTo({ y: r * ITEM, animated: true });
  };
  const [onScroll] = useState(() => Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: true }));
  // Tick as each row passes the middle (re-subscribed each render so it sees the latest props).
  useEffect(() => {
    const id = y.addListener(({ value: off }) => tick(rowAt(off)));
    return () => y.removeListener(id);
  });
  const fade = c.sheet;
  return (
    <View style={{ flex: col.flex ?? 1, gap: 6 }}>
      <Text style={[st.colLabel, { color: c.fg2 }]}>{col.label}</Text>
      <View style={{ height: ITEM * ROWS }}>
        <View pointerEvents="none" style={[st.band, { backgroundColor: c.fill2 }]} />
        <Animated.ScrollView ref={ref} testID={testID} nestedScrollEnabled showsVerticalScrollIndicator={false}
          snapToInterval={ITEM} scrollEventThrottle={16} onScroll={onScroll}
          // Between "fast" (0.9, stopped dead) and "normal" (0.985 on Android, ran on too long).
          decelerationRate={0.95}
          contentOffset={{ x: 0, y: start }} // open on the value, not on row 0
          onScrollBeginDrag={() => clearTimeout(snapTimer.current)}
          onMomentumScrollBegin={() => clearTimeout(snapTimer.current)}
          // A slow release has no momentum phase: snap shortly after, unless a fling starts first.
          onScrollEndDrag={(e) => { const off = e.nativeEvent.contentOffset.y; snapTimer.current = setTimeout(() => settle(off), 120); }}
          onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.y)}
          contentContainerStyle={{ paddingVertical: ITEM * Math.floor(ROWS / 2) }}>
          {Array.from({ length: n * copies }, (_, r) => {
            const o = col.options[r % n];
            const on = o.value === value;
            // The middle copy keeps the plain testID; the copies around it get -c<copy>.
            const id = `${testID}-${o.value || 'none'}${r >= mid && r < mid + n ? '' : `-c${Math.floor(r / n)}`}`;
            const input = [-2, -1, 0, 1, 2].map((k) => (r + k) * ITEM);
            const drum = {
              opacity: y.interpolate({ inputRange: input, outputRange: [0.25, 0.55, 1, 0.55, 0.25], extrapolate: 'clamp' }),
              transform: [{ perspective: 500 },
                { rotateX: y.interpolate({ inputRange: input, outputRange: ['-55deg', '-28deg', '0deg', '28deg', '55deg'], extrapolate: 'clamp' }) },
                { scale: y.interpolate({ inputRange: input, outputRange: [0.8, 0.9, 1.08, 0.9, 0.8], extrapolate: 'clamp' }) }],
            };
            return (
              <Pressable key={r} testID={id} accessibilityRole="button"
                accessibilityState={{ selected: on }} accessibilityLabel={`${col.label} ${o.label}`}
                onPress={() => { ref.current?.scrollTo({ y: r * ITEM, animated: true }); pick(r); }}
                style={st.item}>
                <Animated.Text style={[type.monoBig, drum, { color: c.fg, fontSize: 22, lineHeight: 28 }]}>{o.label}</Animated.Text>
              </Pressable>
            );
          })}
        </Animated.ScrollView>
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
  children?: ReactNode; // shown under the wheels, e.g. the meal choice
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

function Sheet({ title, note, columns, value, onCancel, onDone, onClear, testID, children }: SheetProps) {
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
      {children}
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
