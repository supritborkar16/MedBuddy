import { requireOptionalNativeModule } from 'expo';
import type * as NotificationsModule from 'expo-notifications';
import { Platform } from 'react-native';

import { api } from './api';
import { loadSettings } from './settings';

const CHANNEL = 'doses';

/** expo-notifications needs the ExpoApplication native module at import time; some Expo Go builds lack it and the
 * app crashed on launch. Load it only when present, so reminders degrade instead of taking the app down. */
function loadNotifications(): typeof NotificationsModule | null {
  if (!requireOptionalNativeModule('ExpoApplication')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- conditional load is the point
    return require('expo-notifications');
  } catch (e) {
    console.warn('Notifications unavailable in this build', e);
    return null;
  }
}

const Notifications = loadNotifications();

/** The native alarm (modules/medbuddy-alarm): only in the dev build, absent in Expo Go. */
type AlarmModule = {
  setAlarms(json: string): void; snooze(json: string, minutes: number): void; stop(): void;
  setShowWhenLocked(on: boolean): void; canFullScreen(): boolean; openFullScreenSettings(): void;
};
export const alarmModule = Platform.OS === 'android' ? requireOptionalNativeModule<AlarmModule>('MedbuddyAlarm') : null;

Notifications?.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Channel first: Android 13+ shows the permission prompt only after one exists. */
async function ensureChannel(Notifications: typeof NotificationsModule): Promise<string | undefined> {
  if (Platform.OS !== 'android') return undefined;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Dose reminders', importance: Notifications.AndroidImportance.HIGH });
    return CHANNEL;
  } catch (e) {
    // shortcut: Expo Go 58's bundled module throws a NullPointerException here; a dev build uses the real module.
    console.warn('Dose channel unavailable, using the default channel', e);
    return undefined;
  }
}

/** Re-create one daily local reminder per medication time. Deterministic: mirrors the server schedule. */
export async function syncReminders(): Promise<boolean> {
  if (!Notifications) return false;
  try {
    const settings = await loadSettings();
    if (!settings.reminders) { // turned off in Settings: clear, and don't ask for permission
      await Notifications.cancelAllScheduledNotificationsAsync();
      alarmModule?.setAlarms('[]');
      return false;
    }
    const channelId = await ensureChannel(Notifications);
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return false;
    // Fetch before clearing: when the server was unreachable, clearing first wiped every alarm and none came back.
    const meds = await api.medications('active');
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (alarmModule && settings.alarm) {
      // Unique per medicine and time, so a re-sync replaces each alarm instead of stacking a second one.
      alarmModule.setAlarms(JSON.stringify(meds.flatMap((m) => m.times.map((t) => {
        const [hour, minute] = t.split(':').map(Number);
        return { id: m.id * 10000 + hour * 100 + minute, hour, minute, title: m.product.brand_name, body: m.dose_text ?? '', medicationId: m.id,
          form: m.product.dosage_form };
      }))));
      return true;
    }
    alarmModule?.setAlarms('[]');
    for (const m of meds) {
      for (const t of m.times) {
        const [hour, minute] = t.split(':').map(Number);
        await Notifications.scheduleNotificationAsync({
          content: { title: `Time for ${m.product.brand_name}`, body: m.dose_text ?? 'Open MedBuddy to log this dose.', data: { medication_id: m.id } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId },
        });
      }
    }
    console.log(`[reminders] scheduled ${(await Notifications.getAllScheduledNotificationsAsync()).length}`);
    return true;
  } catch (e) {
    console.warn('Reminder sync failed', e); // reminders are best-effort; the in-app schedule stays the source of truth
    return false;
  }
}
