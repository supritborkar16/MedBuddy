import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { CalendarDays, House, Pill, User } from 'lucide-react-native';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { SharedValue, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useSettings } from '@/lib/settings';
import { CRIMSON, scaled, type, useColors } from '@/lib/theme';


export const BAR_HEIGHT = 64;

/** Space a tab screen leaves at the bottom so the floating bar never covers its last row (0 outside the tabs). */
const InsetCtx = createContext(0);
export const useTabInset = () => useContext(InsetCtx);

export function TabInsetProvider({ children }: { children: ReactNode }) {
  const bottom = useSafeAreaInsets().bottom;
  return <InsetCtx.Provider value={BAR_HEIGHT + Math.max(bottom, 14) + 12}>{children}</InsetCtx.Provider>;
}

/** Lucide line art, same set as the rest of the app: house, pill, calendar, person. */
const GLYPHS = { index: House, medicines: Pill, timeline: CalendarDays, profile: User } as const;
function Glyph({ name, color }: { name: string; color: string }) {
  const G = GLYPHS[name as keyof typeof GLYPHS] ?? House;
  return <G size={19} color={color} strokeWidth={1.7} />;
}

/** One spring for every slide, so the bar and the switches move alike. */
export const SLIDE = { damping: 20, stiffness: 240, mass: 0.9 } as const;
const PAD = 6;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Floating dark slab with soft 22 px corners; a crimson block sits under the active tab, which is two units wide and
 * shows its label. Everything follows one shared value, pos (the tab index, fractional while moving), on the UI
 * thread: the block, the widths and the labels never wait for JavaScript, so a busy screen can't make the bar stutter.
 * Drag the block sideways to pick a tab; letting go opens the one under it. No plus button: Add lives in the
 * Medicines search and on an empty Home. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const c = useColors();
  const bottom = Math.max(useSafeAreaInsets().bottom, 14);
  const { settings } = useSettings();
  const n = state.routes.length;
  const [unit, setUnit] = useState(0); // the active tab takes 2 units, the others 1
  const pos = useSharedValue(state.index);
  const from = useSharedValue(0);
  const at = useSharedValue(state.index);
  const u = useSharedValue(0);
  const index = useRef(state.index);
  useEffect(() => {
    index.current = state.index;
    at.set(state.index);
    pos.set(settings.reduceMotion ? state.index : withSpring(state.index, SLIDE));
  }, [state.index, settings.reduceMotion, pos, at]);

  const open = (i: number) => {
    const route = state.routes[i];
    const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (i !== index.current && !e.defaultPrevented) navigateToTab(route.key);
    else pos.set(withSpring(index.current, SLIDE)); // prevented: slide back
  };
  const tick = () => { if (settings.haptics) Haptics.selectionAsync().catch(() => {}); };
  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-14, 14],
    onActivate: () => { 'worklet'; from.set(pos.value); },
    onUpdate: (e) => {
      'worklet';
      if (!u.value) return;
      const p = Math.min(Math.max(from.value + e.translationX / u.value, 0), n - 1);
      pos.set(p);
      const r = Math.round(p);
      if (r !== at.value) { at.set(r); scheduleOnRN(tick); }
    },
    onDeactivate: () => {
      'worklet';
      const r = Math.round(pos.value);
      pos.set(withSpring(r, SLIDE));
      scheduleOnRN(open, r);
    },
  });
  const block = useAnimatedStyle(() => ({ transform: [{ translateX: pos.value * u.value }] }));

  return (
    <View pointerEvents="box-none" style={[st.wrap, { bottom }]}>
      <GestureDetector gesture={pan}>
        <View style={[st.bar, { borderColor: c.edge }]}
          onLayout={(e) => { const w = (e.nativeEvent.layout.width - PAD * 2 - 2) / (n + 1); u.set(w); setUnit(w); }}>
          {unit ? (
            <Animated.View pointerEvents="none" style={[st.indicator, { width: unit * 2, boxShadow: `0 8px 20px -8px ${c.glow}` }, block]}>
              <LinearGradient colors={CRIMSON} style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} />
            </Animated.View>
          ) : null}
          {state.routes.map((route, i) => {
            const { options } = descriptors[route.key];
            const title = (options.title ?? route.name) as string;
            const press = () => { if (i !== index.current) tick(); open(i); };
            return (
              <Tab key={route.key} testID={options.tabBarButtonTestID} i={i} on={state.index === i} pos={pos} u={u} title={title}
                name={route.name} onPress={press} scale={settings.textScale} still={settings.reduceMotion} idle={c.fg2} />
            );
          })}
        </View>
      </GestureDetector>
    </View>
  );
}

function Tab({ testID, i, on, pos, u, title, name, onPress, scale, still, idle }: {
  testID?: string; i: number; on: boolean; pos: SharedValue<number>; u: SharedValue<number>; title: string; name: string;
  onPress: () => void; scale: number; still: boolean; idle: string;
}) {
  const press = useSharedValue(1);
  // t: 1 when this tab is the active one, 0 when it is a neighbour's turn; in between while sliding.
  const box = useAnimatedStyle(() => {
    const t = Math.max(0, 1 - Math.abs(pos.value - i));
    // flexGrow, not flex: Reanimated keeps a prop it was once given, so it must be switched off explicitly once widths are known.
    return { width: u.value ? u.value * (1 + t) : 0, flexGrow: u.value ? 0 : 1, transform: [{ scale: press.value }] };
  });
  const icon = useAnimatedStyle(() => {
    const t = Math.max(0, 1 - Math.abs(pos.value - i));
    return { transform: [{ scale: 1 + 0.12 * t }] };
  });
  const lit = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(pos.value - i)) }));
  const label = useAnimatedStyle(() => {
    const t = Math.max(0, 1 - Math.abs(pos.value - i));
    return { opacity: t * t, maxWidth: 140 * t, marginLeft: 7 * t, transform: [{ translateX: -8 * (1 - t) }] };
  });
  const dip = (v: number) => { if (!still) press.set(withSpring(v, { damping: 14, stiffness: 420 })); };
  return (
    <AnimatedPressable testID={testID} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={title}
      onPress={onPress} onPressIn={() => dip(0.92)} onPressOut={() => dip(1)} style={[st.tab, box]}>
      <Animated.View style={icon}>
        <Glyph name={name} color={idle} />
        <Animated.View style={[StyleSheet.absoluteFill, lit]}><Glyph name={name} color="#FFFFFF" /></Animated.View>
      </Animated.View>
      <Animated.View style={[{ overflow: 'hidden' }, label]}>
        <Text style={[scaled(type.headline, scale), { color: '#FFFFFF' }]} numberOfLines={1}>{title}</Text>
      </Animated.View>
    </AnimatedPressable>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 18, right: 18 },
  bar: { height: BAR_HEIGHT, borderRadius: 22, flexDirection: 'row', alignItems: 'center', padding: PAD,
    backgroundColor: '#1E1414', borderWidth: 1, boxShadow: '0 14px 30px -12px rgba(0,0,0,0.9)' },
  indicator: { position: 'absolute', left: PAD, top: PAD, bottom: PAD, borderRadius: 16 },
  tab: { height: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, overflow: 'hidden' },
});
