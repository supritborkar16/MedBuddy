import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import type * as NotificationsModule from 'expo-notifications';
import { Platform } from 'react-native';

import { api, Medication } from './api';
import { failed } from './failures';
import { loadSettings, Settings } from './settings';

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
  setAlarms(json: string, config: string): void; snooze(json: string, minutes: number): void; stop(id?: number | null): void;
  test(): void; setShowWhenLocked(on: boolean): void; setSecure(on: boolean): void;
  canFullScreen(): boolean; openFullScreenSettings(): void; batteryOptimised(): boolean; openBatterySettings(): void;
  openSoundSettings(alarm: boolean): void; openVolume(): void;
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

/** One id per medicine and time, shared with the native module so a logged dose can cancel its follow-ups. */
const alarmId = (mid: number, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return mid * 10000 + h * 100 + m;
};

/** A dose was logged in the app: drop its ring-again and missed-dose nudge, and check the pack. */
export function answered(mid: number, hhmm: string) {
  alarmModule?.stop(alarmId(mid, hhmm));
  checkStock();
}

/** What the native module needs from Settings → Reminders (it schedules without JS running). */
function nativeConfig(s: Settings) {
  return JSON.stringify({
    alarm: s.alarm, ringAgain: s.ringAgain, againMinutes: s.snoozeMinutes, nudgeMinutes: s.nudgeMinutes,
    quietFrom: s.quiet.on ? s.quiet.from : '', quietTo: s.quiet.on ? s.quiet.to : '', weekendShift: s.weekendShift,
    hideNames: !s.lockScreenNames,
  });
}

/** Quiet hours hold notes (not doses) until they end. Returns the hour and minute a note may show at. */
function noteTime(s: Settings): [number, number] {
  const [h, m] = (s.quiet.on && s.quiet.to > '09:00' ? s.quiet.to : '09:00').split(':').map(Number);
  return [h, m];
}

/** Settings → Expiry reminder: one note at 09:00 (or when quiet hours end), N days before each pack expires. */
async function scheduleExpiry(N: typeof NotificationsModule, s: Settings, meds: Medication[], channelId?: string) {
  if (!s.expiryDays) return;
  const [hour, minute] = noteTime(s);
  for (const m of meds) {
    if (!m.expiry_date) continue;
    const at = new Date(`${m.expiry_date}T00:00:00`);
    at.setDate(at.getDate() - s.expiryDays);
    at.setHours(hour, minute, 0, 0);
    if (at <= new Date()) continue; // already inside the window: Home shows it
    await N.scheduleNotificationAsync({
      content: { title: s.lockScreenNames ? `${m.product.brand_name} expires in ${s.expiryDays} days` : 'A medicine expires soon',
        body: 'Check the pack and talk to your pharmacist about a new one.', data: { medication_id: m.id } },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: at, channelId },
    });
  }
}

const LOW_KEY = 'medbuddy.lowStockNotified';

/** Settings → Running low: one note when a pack reaches the threshold, again only after it is refilled above it. */
export async function checkStock() {
  if (!Notifications) return;
  try {
    const s = await loadSettings();
    if (!s.reminders || !s.lowStock) return;
    const meds = await api.medications('active');
    const before: number[] = JSON.parse((await AsyncStorage.getItem(LOW_KEY)) ?? '[]');
    const low = meds.filter((m) => m.doses_left != null && m.doses_left <= s.lowStock);
    for (const m of low.filter((x) => !before.includes(x.id))) {
      await Notifications.scheduleNotificationAsync({
        content: { title: s.lockScreenNames ? `${m.product.brand_name} is running low` : 'A medicine is running low',
          body: `${m.doses_left} dose${m.doses_left === 1 ? '' : 's'} left in the pack.`, data: { medication_id: m.id } },
        trigger: null,
      });
    }
    await AsyncStorage.setItem(LOW_KEY, JSON.stringify(low.map((m) => m.id)));
    delete failed.stock;
  } catch (e) {
    failed.stock = true;
    console.warn('Stock check failed', e);
  }
}

/** Settings → Send a test reminder. */
export async function testReminder() {
  if (alarmModule) { alarmModule.test(); return true; }
  if (!Notifications) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Test reminder', body: 'This is how your doses will ring' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5 },
  });
  return true;
}

/** Re-create one daily local reminder per medication time. Deterministic: mirrors the server schedule. */
export async function syncReminders(): Promise<boolean> {
  if (!Notifications) return false;
  delete failed.sync; // set again below if this run fails
  try {
    const settings = await loadSettings();
    if (!settings.reminders) { // turned off in Settings: clear, and don't ask for permission
      await Notifications.cancelAllScheduledNotificationsAsync();
      alarmModule?.setAlarms('[]', nativeConfig(settings));
      return false;
    }
    const channelId = await ensureChannel(Notifications);
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return false;
    // Fetch before clearing: when the server was unreachable, clearing first wiped every alarm and none came back.
    const meds = await api.medications('active');
    await Notifications.cancelAllScheduledNotificationsAsync();
    await scheduleExpiry(Notifications, settings, meds, channelId);
    checkStock();
    if (alarmModule) {
      // The native module rings both styles (alarm or notification), so ring-again, nudges, quiet hours and weekend
      // times work either way. Unique per medicine and time, so a re-sync replaces each alarm instead of stacking.
      alarmModule.setAlarms(JSON.stringify(meds.flatMap((m) => m.times.map((t) => {
        const [hour, minute] = t.split(':').map(Number);
        return { id: alarmId(m.id, t), hour, minute, title: m.product.brand_name, body: m.dose_text ?? '', medicationId: m.id,
          form: m.product.dosage_form };
      }))), nativeConfig(settings));
      return true;
    }
    // Expo Go: one plain notification per dose; the native-only extras are not available here.
    for (const m of meds) {
      for (const t of m.times) {
        const [hour, minute] = t.split(':').map(Number);
        await Notifications.scheduleNotificationAsync({
          content: { title: `Time for ${m.product.brand_name}`, body: m.dose_text ?? 'Open MedBuddy to log this dose.', data: { medication_id: m.id } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId },
        });
      }
    }
    return true;
  } catch (e) {
    failed.sync = true;
    console.warn('Reminder sync failed', e); // reminders are best-effort; the in-app schedule stays the source of truth
    return false;
  }
}

export type Problem = { key: 'notifications' | 'battery' | 'fullscreen' | 'sync' | 'stock' | 'settings'; title: string; sub: string;
  fix: () => unknown };

/** What will stop reminders from ringing on this phone, for the warning at the top of Settings. */
export async function reminderProblems(alarm: boolean, openAppSettings: () => void): Promise<Problem[]> {
  const out: Problem[] = [];
  if (failed.sync) out.push({ key: 'sync', title: 'Reminders were not scheduled', sub: 'MedBuddy could not reach the server. Tap to try again.', fix: syncReminders });
  if (failed.stock) out.push({ key: 'stock', title: 'Could not check what is running low', sub: 'Tap to try again.', fix: checkStock });
  if (failed.settings) out.push({ key: 'settings', title: 'Your last settings change was not saved', sub: 'Change it again to retry.', fix: () => {} });
  if (Notifications && (await Notifications.getPermissionsAsync().catch(() => null))?.status !== 'granted') {
    out.push({ key: 'notifications', title: 'Notifications are off for MedBuddy', sub: 'Reminders cannot show. Tap to allow them.',
      fix: openAppSettings });
  }
  if (alarmModule?.batteryOptimised()) {
    out.push({ key: 'battery', title: 'Reminders may be late', sub: 'Battery optimisation is on for MedBuddy. Tap to turn it off.',
      fix: () => alarmModule!.openBatterySettings() });
  }
  if (alarm && alarmModule && !alarmModule.canFullScreen()) {
    out.push({ key: 'fullscreen', title: 'Alarms show as a banner', sub: 'Full-screen alarms are off for MedBuddy. Tap to allow them.',
      fix: () => alarmModule!.openFullScreenSettings() });
  }
  return out;
}
