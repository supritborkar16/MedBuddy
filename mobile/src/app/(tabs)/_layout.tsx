import { Tabs } from 'expo-router';
import { useState } from 'react';

import { GlassProvider, GlassTabBar, Target } from '@/components/GlassTabBar';

// Floating glass tab bar (components/GlassTabBar); icons and tab colours live in TAB_META there.
const TABS = [['index', 'Summary'], ['medicines', 'Medicines'], ['safety', 'Safety'], ['timeline', 'Timeline']];

export default function TabLayout() {
  const [target, setTarget] = useState<Target | null>(null);
  return (
    <GlassProvider setTarget={setTarget}>
      <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <GlassTabBar {...p} target={target} />}>
        {TABS.map(([name, title]) => (
          <Tabs.Screen key={name} name={name} options={{ title, tabBarButtonTestID: `tab-${title.toLowerCase()}` }} />
        ))}
      </Tabs>
    </GlassProvider>
  );
}
