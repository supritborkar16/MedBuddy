import { HostGrotesk_400Regular, HostGrotesk_500Medium } from '@expo-google-fonts/host-grotesk';
import { JetBrainsMono_400Regular, JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ConfirmProvider, useConfirm } from '@/components/Confirm';
import { Button, IconBubble, T } from '@/components/ui';
import { authenticate, authenticating, onUnlock } from '@/lib/lock';
import { alarmModule, syncReminders } from '@/lib/reminders';
import { SettingsProvider, useSettings } from '@/lib/settings';
import { useColors, useNavTheme } from '@/lib/theme';
import { checkForUpdate, firstTimeSeen, offer } from '@/lib/updates';

export default function RootLayout() {
  return <GestureHandlerRootView style={{ flex: 1 }}><SettingsProvider><Root /></SettingsProvider></GestureHandlerRootView>;
}

function Root() {
  const c = useColors();
  const navTheme = useNavTheme();
  const [fonts, fontError] = useFonts({ HostGrotesk_400Regular, HostGrotesk_500Medium, JetBrainsMono_400Regular, JetBrainsMono_500Medium });
  const { settings } = useSettings();
  useEffect(() => { syncReminders(); }, []);
  useEffect(() => { alarmModule?.setSecure(settings.hideInRecents); }, [settings.hideInRecents]);
  // A font that fails to load falls back to the system font rather than blocking the app.
  if (!fonts && !fontError) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style="light" />
      {/* Screens draw their own nav row and title (components/ui Screen); confirm / error sheets come from Confirm. */}
      <ConfirmProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
        <LockGate />
        <UpdateCheck />
      </ConfirmProvider>
    </ThemeProvider>
  );
}

/** Settings → App lock: covers the app on launch and after [lockAfter] seconds away. The ringing alarm stays usable. */
function LockGate() {
  const c = useColors();
  const { settings, loaded } = useSettings();
  const path = usePathname();
  // Locked from launch; turning app lock on in Settings unlocks on the way (onUnlock), so it does not lock at once.
  const [locked, setLocked] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const away = useRef<number | null>(null);
  const on = loaded && settings.appLock;
  useEffect(() => onUnlock(() => { setLocked(false); setMsg(null); }), []);
  const unlock = useCallback(() => { authenticate('Unlock MedBuddy').then(setMsg); }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background' && !authenticating()) away.current = Date.now();
      if (st === 'active' && away.current != null && Date.now() - away.current >= settings.lockAfter * 1000) setLocked(true);
    });
    return () => sub.remove();
  }, [settings.lockAfter]);

  const show = on && locked && !path.startsWith('/alarm');
  useEffect(() => { if (show) unlock(); }, [show, unlock]);
  if (!show) return null;
  return (
    <View testID="lock-screen" style={[StyleSheet.absoluteFill, st.lock, { backgroundColor: c.bg }]}>
      <IconBubble icon="lock" />
      <T v="title2">MedBuddy is locked</T>
      {msg ? <T v="footnote" color={c.fg2}>{msg}</T> : null}
      <View style={{ alignSelf: 'stretch' }}><Button title="Unlock" testID="unlock" onPress={unlock} /></View>
    </View>
  );
}

const st = StyleSheet.create({
  lock: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 },
});

/** Settings → Check for updates: once a day at launch; each new version is offered once, then waits in Profile. */
function UpdateCheck() {
  const confirm = useConfirm();
  const { settings, loaded } = useSettings();
  const on = loaded && settings.updateCheck;
  const done = useRef(false);
  useEffect(() => {
    if (!on || done.current) return;
    done.current = true;
    checkForUpdate()
      .then(async (rel) => { if (rel && await firstTimeSeen(rel)) await offer(confirm, rel); })
      .catch(() => {}); // offline is normal: try again tomorrow
  }, [on, confirm]);
  return null;
}
