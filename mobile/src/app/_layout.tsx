import { HostGrotesk_400Regular, HostGrotesk_500Medium } from '@expo-google-fonts/host-grotesk';
import { JetBrainsMono_400Regular, JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';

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
  const [fonts, fontError] = useFonts({ HostGrotesk_400Regular, HostGrotesk_500Medium, JetBrainsMono_400Regular, JetBrainsMono_500Medium });
  useEffect(() => { syncReminders(); }, []);
  // A font that fails to load falls back to the system font rather than blocking the app.
  if (!fonts && !fontError) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style="light" />
      {/* Screens draw their own nav row and title (components/ui Screen); confirm / error sheets come from Confirm. */}
      <ConfirmProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
      </ConfirmProvider>
    </ThemeProvider>
  );
}
