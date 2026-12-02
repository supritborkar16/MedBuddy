import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { api } from './api';

const CHANNEL = 'doses';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Channel first: Android 13+ shows the permission prompt only after one exists. */
async function ensureChannel(): Promise<string | undefined> {
  if (Platform.OS !== 'android') return undefined;
  try {
    // eslint-disable-next-line import/namespace -- re-exported via `export *`; the rule can't follow it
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
  try {
    const channelId = await ensureChannel();
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (status !== 'granted') return false;
    for (const m of await api.medications('active')) {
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
