import { Tabs } from 'expo-router';

import { TabBar, TabInsetProvider } from '@/components/TabBar';

const TABS = [['index', 'Home'], ['medicines', 'Medicines'], ['timeline', 'Timeline'], ['profile', 'Profile']];

export default function TabLayout() {
  return (
    <TabInsetProvider>
      <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <TabBar {...p} />}>
        {TABS.map(([name, title]) => (
          <Tabs.Screen key={name} name={name} options={{ title, tabBarButtonTestID: `tab-${title.toLowerCase()}` }} />
        ))}
      </Tabs>
    </TabInsetProvider>
  );
}
