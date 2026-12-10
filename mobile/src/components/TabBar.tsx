import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Animated, Easing, LayoutAnimation, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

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

/** Home, a medicine bottle, a calendar, a person (design/redesign/nav-settings.html, version B). 24 grid, stroke 1.6. */
function Glyph({ name, color }: { name: string; color: string }) {
  const p = { stroke: color, strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      {name === 'index' ? <Path {...p} d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" /> : null}
      {name === 'medicines' ? (
        <>
          <Rect {...p} x="6.5" y="3.5" width="11" height="3.5" rx="1" />
          <Path {...p} d="M7.5 7h9v12a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2z" />
          <Path {...p} d="M12 11.5v5M9.5 14h5" />
        </>
      ) : null}
      {name === 'timeline' ? (
        <>
          <Rect {...p} x="4" y="5" width="16" height="15" rx="3" />
          <Path {...p} d="M4 10h16M8.5 3v4M15.5 3v4" />
          <Path {...p} strokeWidth={2.4} d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" />
        </>
      ) : null}
      {name === 'profile' ? (
        <>
          <Circle {...p} cx="12" cy="9" r="3.5" />
          <Path {...p} d="M5.5 19.5a6.5 6.5 0 0 1 13 0" />
        </>
      ) : null}
    </Svg>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const MOVE = 300; // ms: the indicator slide and the tabs' width change run together
const PAD = 6;

/** Floating dark slab with soft 22 px corners; a crimson block slides under the active tab, which widens to show its
 * label. Every animation runs on the native driver except the tabs' width change (one LayoutAnimation per switch).
 * No plus button: Add lives in the Medicines search and on an empty Home. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const c = useColors();
  const bottom = Math.max(useSafeAreaInsets().bottom, 14);
  const { settings } = useSettings();
  const [unit, setUnit] = useState(0); // the active tab takes 2 units, the others 1
  const [x] = useState(() => new Animated.Value(state.index));
  useEffect(() => {
    Animated.timing(x, { toValue: state.index, duration: settings.reduceMotion ? 0 : MOVE, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
  }, [state.index, x, settings.reduceMotion]);
  const n = state.routes.length;
  return (
    <View pointerEvents="box-none" style={[st.wrap, { bottom }]}>
      <View style={[st.bar, { borderColor: c.edge }]}
        onLayout={(e) => setUnit((e.nativeEvent.layout.width - PAD * 2 - 2) / (n + 1))}>
        {unit ? (
          <Animated.View pointerEvents="none" style={[st.indicator, { width: unit * 2, boxShadow: `0 8px 20px -8px ${c.glow}`,
            transform: [{ translateX: x.interpolate({ inputRange: [0, n - 1], outputRange: [0, unit * (n - 1)] }) }] }]}>
            <LinearGradient colors={CRIMSON} style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} />
          </Animated.View>
        ) : null}
        {state.routes.map((route, i) => {
          const { options } = descriptors[route.key];
          const on = state.index === i;
          const title = (options.title ?? route.name) as string;
          const press = () => {
            const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!on && !e.defaultPrevented) {
              if (settings.haptics) Haptics.selectionAsync().catch(() => {});
              LayoutAnimation.configureNext(LayoutAnimation.create(MOVE, 'easeInEaseOut', 'opacity'));
              navigateToTab(route.key);
            }
          };
          return (
            <Tab key={route.key} testID={options.tabBarButtonTestID} on={on} title={title} name={route.name} onPress={press}
              scale={settings.textScale} width={unit ? unit * (on ? 2 : 1) : undefined} idle={c.fg2} />
          );
        })}
      </View>
    </View>
  );
}

function Tab({ testID, on, title, name, onPress, scale, width, idle }: {
  testID?: string; on: boolean; title: string; name: string; onPress: () => void; scale: number; width?: number; idle: string;
}) {
  const [press] = useState(() => new Animated.Value(1));
  const [pop] = useState(() => new Animated.Value(on ? 1 : 0));
  const still = useSettings().settings.reduceMotion;
  useEffect(() => {
    if (still) pop.setValue(on ? 1 : 0);
    else Animated.spring(pop, { toValue: on ? 1 : 0, useNativeDriver: true, speed: 14, bounciness: 10 }).start();
  }, [on, pop, still]);
  const spring = (v: number) => !still && Animated.spring(press, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 8 }).start();
  return (
    <AnimatedPressable testID={testID} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={title}
      onPress={onPress} onPressIn={() => spring(0.9)} onPressOut={() => spring(1)}
      style={[st.tab, width ? { width } : { flex: on ? 2 : 1 }, { transform: [{ scale: press }] }]}>
      <Animated.View style={{ transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
        { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [0, -0.5] }) }] }}>
        <Glyph name={name} color={on ? '#FFFFFF' : idle} />
      </Animated.View>
      {on ? (
        <Animated.View style={{ flexShrink: 1, opacity: pop, transform: [{ translateX: pop.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }] }}>
          <Text style={[scaled(type.headline, scale), { color: '#FFFFFF' }]} numberOfLines={1}>{title}</Text>
        </Animated.View>
      ) : null}
    </AnimatedPressable>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 18, right: 18 },
  bar: { height: BAR_HEIGHT, borderRadius: 22, flexDirection: 'row', alignItems: 'center', padding: PAD,
    backgroundColor: 'rgba(30,20,20,0.96)', borderWidth: 1, boxShadow: '0 14px 30px -12px rgba(0,0,0,0.9)' },
  indicator: { position: 'absolute', left: PAD, top: PAD, bottom: PAD, borderRadius: 16 },
  tab: { height: '100%', flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
