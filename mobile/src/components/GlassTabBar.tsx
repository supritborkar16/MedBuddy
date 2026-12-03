import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { ComponentRef, createContext, ReactNode, RefObject, useContext } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabIcon, TabIconName } from '@/components/TabIcon';
import { useSettings } from '@/lib/settings';
import { ColorKey, useColors } from '@/lib/theme';

export const BAR_HEIGHT = 70;
export type Target = RefObject<ComponentRef<typeof View> | null>;

/** Lets the focused tab screen hand its content to the bar to blur (Android blurs a BlurTargetView, not the window). */
const GlassCtx = createContext<{ setTarget: (t: Target) => void; inset: number } | null>(null);
export const useGlass = () => useContext(GlassCtx);
/** Space a tab screen leaves at the bottom so the floating bar never covers its last row. */
export function useTabInset() {
  return useContext(GlassCtx)?.inset ?? 0;
}

export function GlassProvider({ children, setTarget }: { children: ReactNode; setTarget: (t: Target) => void }) {
  const bottom = useSafeAreaInsets().bottom;
  return <GlassCtx.Provider value={{ setTarget, inset: BAR_HEIGHT + Math.max(bottom, 12) + 8 }}>{children}</GlassCtx.Provider>;
}

/** Tab tints (decorative: they appear only here and in the journal, never as meaning inside content). */
export const TAB_META: Record<string, { icon: TabIconName; color: ColorKey }> = {
  index: { icon: 'heart', color: 'heart' },
  medicines: { icon: 'pill', color: 'fg' },
  safety: { icon: 'shield', color: 'indigo' },
  timeline: { icon: 'calendar', color: 'taupe' },
};

/** Floating frosted-glass pill: blur + top-lit sheen + bright rim, glossy 3D icon on the selected tab. */
export function GlassTabBar({ state, descriptors, emitter, navigateToTab, target }: BottomTabBarProps & { target: Target | null }) {
  const c = useColors();
  const dark = useColorScheme() === 'dark';
  const bottom = Math.max(useSafeAreaInsets().bottom, 12);
  const { settings } = useSettings();
  return (
    <View pointerEvents="box-none" style={[st.wrap, { bottom }]}>
      <View style={[st.bar, { boxShadow: dark ? '0 10px 24px rgba(0,0,0,0.5)' : '0 10px 24px rgba(42,29,24,0.16)' }]}>
        <BlurView style={StyleSheet.absoluteFill} intensity={dark ? 55 : 70} tint={dark ? 'dark' : 'light'}
          blurMethod="dimezisBlurViewSdk31Plus" blurTarget={target ?? undefined} />
        <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
          colors={dark ? ['rgba(255,255,255,0.10)', 'rgba(22,21,20,0.62)'] : ['rgba(255,255,255,0.55)', 'rgba(250,249,244,0.72)']} />
        <View pointerEvents="none" style={[st.rim, { borderColor: dark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.7)' }]} />
        <LinearGradient pointerEvents="none" start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={st.shine}
          colors={['rgba(255,255,255,0)', dark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0)']} />
        {state.routes.map((route, i) => {
          const { options } = descriptors[route.key];
          const meta = TAB_META[route.name];
          const on = state.index === i;
          const title = (options.title ?? route.name) as string;
          const press = () => {
            const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!on && !e.defaultPrevented) {
              if (settings.haptics) Haptics.selectionAsync().catch(() => {});
              navigateToTab(route.key);
            }
          };
          return (
            <Pressable key={route.key} testID={options.tabBarButtonTestID} accessibilityRole="tab"
              accessibilityState={{ selected: on }} accessibilityLabel={title} onPress={press}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              style={({ pressed }) => [st.tab, pressed && { transform: [{ scale: 0.92 }] }]}>
              {meta ? <TabIcon name={meta.icon} on={on} /> : null}
              <Text numberOfLines={1} style={[st.label, { color: on && meta ? c[meta.color] : c.fg2 }]}>{title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14 },
  bar: {
    height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6,
    overflow: 'hidden', ...Platform.select({ android: { backgroundColor: 'transparent' } }),
  },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: BAR_HEIGHT / 2, borderWidth: 1 },
  shine: { position: 'absolute', top: 0, left: 40, right: 40, height: 1 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, height: BAR_HEIGHT },
  label: { fontSize: 11, fontWeight: '600', letterSpacing: 0.1 },
});
