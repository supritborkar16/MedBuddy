import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { syncReminders } from '@/lib/reminders';
import { useColors } from '@/lib/theme';

export default function RootLayout() {
  const c = useColors();
  useEffect(() => { syncReminders(); }, []);
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerStyle: { backgroundColor: c.bg }, headerTintColor: c.blue, headerTitleStyle: { color: c.fg },
        headerShadowVisible: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Back' }} />
        <Stack.Screen name="add/index" options={{ title: 'Add Medicine' }} />
        <Stack.Screen name="add/confirm" options={{ title: 'Confirm Ingredients' }} />
        <Stack.Screen name="add/unlisted" options={{ title: 'Not Listed' }} />
        <Stack.Screen name="add/result" options={{ title: 'Safety Check', headerBackVisible: false }} />
        <Stack.Screen name="medication/[id]" options={{ title: 'Medicine' }} />
      </Stack>
    </>
  );
}
