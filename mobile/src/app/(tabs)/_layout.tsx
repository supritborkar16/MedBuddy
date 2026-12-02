import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';

import { IconName } from '@/components/ui';
import { useColors } from '@/lib/theme';

const TABS: [string, string, IconName][] = [
  ['index', 'Summary', 'heart'],
  ['medicines', 'Medicines', 'medkit'],
  ['safety', 'Safety', 'shield-checkmark'],
  ['timeline', 'Timeline', 'stats-chart'],
];

export default function TabLayout() {
  const c = useColors();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.med, tabBarStyle: { backgroundColor: c.card, borderTopColor: c.sep } }}>
      {TABS.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{
          title, tabBarButtonTestID: `tab-${title.toLowerCase()}`, tabBarAccessibilityLabel: title,
          tabBarIcon: ({ color, size }) => <Ionicons name={icon} size={size} color={color as string} />,
        }} />
      ))}
    </Tabs>
  );
}
