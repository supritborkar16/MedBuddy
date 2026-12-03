import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { ConfirmProvider } from '@/components/Confirm';
import { syncReminders } from '@/lib/reminders';
import { SettingsProvider } from '@/lib/settings';
import { useColors, useNavTheme } from '@/lib/theme';

export default function RootLayout() {
  return <SettingsProvider><Root /></SettingsProvider>;
}

function Root() {
  const c = useColors();
  const navTheme = useNavTheme();
  useEffect(() => { syncReminders(); }, []);
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style="auto" />
      {/* Screens draw their own iOS-style nav row and large title (components/ui Screen). */}
      {/* Themed confirm / error sheet for every screen (components/Confirm): no native Alert anywhere. */}
      <ConfirmProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
          <Stack.Screen name="add/result" options={{ gestureEnabled: false }} />
        </Stack>
      </ConfirmProvider>
    </ThemeProvider>
  );
}
