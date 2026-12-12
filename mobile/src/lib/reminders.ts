import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { router } from 'expo-router';
import { PermissionsAndroid, Platform } from 'react-native';

import { api, Medication } from './api';
import { failed } from './failures';
import { BACKUP_KEY, loadSettings, Settings } from './settings';

/** The native alarm (modules/medbuddy-alarm): only in the dev build, absent in Expo Go. */
type AlarmModule = {
  setAlarms(json: string, config: string): void; snooze(json: string, minutes: number): void; stop(id?: number | null): void;
  test(): void; setShowWhenLocked(on: boolean): void; setSecure(on: boolean): void;
  canFullScreen(): boolean; openFullScreenSettings(): void; batteryOptimised(): boolean; openBatterySettings(): void;
  openSoundSettings(alarm: boolean): void; openVolume(): void;
  setNotes(json: string): void; note(id: number, title: string, body: string): void; notificationsEnabled(): boolean;
};
export const alarmModule = Platform.OS === 'android' ? requireOptionalNativeModule<AlarmModule>('MedbuddyAlarm') : null;

/** Android 13+ asks before an app may post notifications; older versions allow them unless the user turned them off. */
async function allowNotifications(): Promise<boolean> {
  if (Platform.OS === 'android' && Platform.Version >= 33) {
    const p = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    if (!await PermissionsAndroid.check(p) && await PermissionsAndroid.request(p) !== PermissionsAndroid.RESULTS.GRANTED) return false;
  }
  return alarmModule?.notificationsEnabled() ?? false;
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
function expiryNotes(s: Settings, meds: Medication[]) {
  if (!s.expiryDays) return [];
  const [hour, minute] = noteTime(s);
  return meds.flatMap((m) => {
    if (!m.expiry_date) return [];
    const at = new Date(`${m.expiry_date}T00:00:00`);
    at.setDate(at.getDate() - s.expiryDays);
    at.setHours(hour, minute, 0, 0);
    if (at <= new Date()) return []; // already inside the window: Home shows it
    return [{ id: m.id, at: at.getTime(), title: s.lockScreenNames ? `${m.product.brand_name} expires in ${s.expiryDays} days` : 'A medicine expires soon',
      body: 'Check the pack and talk to your pharmacist about a new one.' }];
  });
}

const LOW_KEY = 'medbuddy.lowStockNotified';

/** Settings → Running low: one note when a pack reaches the threshold, again only after it is refilled above it. */
export async function checkStock() {
  if (!alarmModule) return;
  try {
    const s = await loadSettings();
    if (!s.reminders || !s.lowStock) return;
    const meds = await api.medications('active');
    const before: number[] = JSON.parse((await AsyncStorage.getItem(LOW_KEY)) ?? '[]');
    const low = meds.filter((m) => m.doses_left != null && m.doses_left <= s.lowStock);
    for (const m of low.filter((x) => !before.includes(x.id))) {
      alarmModule.note(m.id + 100000, s.lockScreenNames ? `${m.product.brand_name} is running low` : 'A medicine is running low',
        `${m.doses_left} dose${m.doses_left === 1 ? '' : 's'} left in the pack.`);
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
  if (!alarmModule) return false;
  alarmModule.test();
  return true;
}

/** Re-create one daily alarm per medication time, plus the expiry notes. Deterministic: mirrors the on-phone schedule.
 * Needs the native module (dev or release build); Expo Go has no reminders. */
export async function syncReminders(): Promise<boolean> {
  if (!alarmModule) return false;
  delete failed.sync; // set again below if this run fails
  try {
    const settings = await loadSettings();
    if (!settings.reminders) { // turned off in Settings: clear, and don't ask for permission
      alarmModule.setAlarms('[]', nativeConfig(settings));
      alarmModule.setNotes('[]');
      return false;
    }
    if (!await allowNotifications()) return false;
    const meds = await api.medications('active');
    alarmModule.setNotes(JSON.stringify(expiryNotes(settings, meds)));
    checkStock();
    // The native module rings both styles (alarm or notification), so ring-again, nudges, quiet hours and weekend
    // times work either way. Unique per medicine and time, so a re-sync replaces each alarm instead of stacking.
    alarmModule.setAlarms(JSON.stringify(meds.flatMap((m) => m.times.map((t) => {
      const [hour, minute] = t.split(':').map(Number);
      return { id: alarmId(m.id, t), hour, minute, title: m.product.brand_name, body: m.dose_text ?? '', medicationId: m.id,
        form: m.product.dosage_form };
    }))), nativeConfig(settings));
    return true;
  } catch (e) {
    failed.sync = true;
    console.warn('Reminder sync failed', e); // reminders are best-effort; the in-app schedule stays the source of truth
    return false;
  }
}

const BACKUP_DAYS = 30;

export type Problem = { key: 'backup' | 'notifications' | 'battery' | 'fullscreen' | 'sync' | 'stock' | 'settings'; title: string; sub: string;
  fix: () => unknown };

/** What will stop reminders from ringing on this phone, for the warning at the top of Settings. */
export async function reminderProblems(alarm: boolean, openAppSettings: () => void): Promise<Problem[]> {
  const out: Problem[] = [];
  if (failed.sync) out.push({ key: 'sync', title: 'Reminders were not scheduled', sub: 'MedBuddy could not read your medicines. Tap to try again.', fix: syncReminders });
  if (failed.stock) out.push({ key: 'stock', title: 'Could not check what is running low', sub: 'Tap to try again.', fix: checkStock });
  if (failed.settings) out.push({ key: 'settings', title: 'Your last settings change was not saved', sub: 'Change it again to retry.', fix: () => {} });
  if (alarmModule && !alarmModule.notificationsEnabled()) {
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
  // Data lives only on this phone: nudge towards a backup once there is something to lose.
  const last = await AsyncStorage.getItem(BACKUP_KEY);
  if ((!last || Date.now() - Date.parse(last) > BACKUP_DAYS * 86400000) && (await api.medications('all').catch(() => [])).length) {
    out.push({ key: 'backup', title: last ? `No backup for over ${BACKUP_DAYS} days` : 'Your data is not backed up',
      sub: 'It lives only on this phone. Tap to save a locked backup.', fix: () => router.push('/settings/backup') });
  }
  return out;
}
