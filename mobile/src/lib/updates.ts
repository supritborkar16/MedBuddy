import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import { startActivityAsync } from 'expo-intent-launcher';
import { Platform } from 'react-native';

import type { Ask } from '@/components/Confirm';

import { isNewer, parseRelease, Release } from './core/release';

/** The only code in the app allowed on the network (repo-rules test). It asks GitHub for the latest release and
 * sends nothing about the user: no data, no id, just the request. */
const LATEST = 'https://api.github.com/repos/supritborkar16/MedBuddy/releases/latest';
const CHECKED_KEY = 'medbuddy.updateCheckedAt';
const SEEN_KEY = 'medbuddy.updateSeen';
const DAY = 24 * 60 * 60 * 1000;

export const VERSION = Constants.expoConfig?.version ?? '0.0.0';
/** The offline APK has no INTERNET permission (app.config.js); Expo Go and iOS cannot install an APK. */
export const canUpdate = Platform.OS === 'android' && !Constants.expoConfig?.extra?.offline;

/** A newer release, or null. Without `now` it asks GitHub at most once a day. Throws when GitHub can't be reached. */
export async function checkForUpdate(now = false): Promise<Release | null> {
  if (!canUpdate) return null;
  if (!now && Date.now() - Number(await AsyncStorage.getItem(CHECKED_KEY)) < DAY) return null;
  const r = await fetch(LATEST, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  await AsyncStorage.setItem(CHECKED_KEY, String(Date.now()));
  const rel = parseRelease(await r.json());
  return rel && isNewer(rel.version, VERSION) ? rel : null;
}

/** The launch check offers each version once; after "Later" it waits in Profile → Check for updates. */
export async function firstTimeSeen(rel: Release): Promise<boolean> {
  if ((await AsyncStorage.getItem(SEEN_KEY)) === rel.version) return false;
  await AsyncStorage.setItem(SEEN_KEY, rel.version);
  return true;
}

/** Downloads the APK and hands it to Android's installer. Android installs it only if it is signed with the same key
 * as this app, so a tampered file is refused. The first time, Android asks to allow installs from MedBuddy. */
export async function install(rel: Release): Promise<void> {
  const dest = new File(Paths.cache, 'medbuddy-update.apk');
  if (dest.exists) dest.delete();
  const apk = await File.downloadFileAsync(rel.apkUrl, dest, { idempotent: true });
  await startActivityAsync('android.intent.action.VIEW', {
    data: apk.contentUri, type: 'application/vnd.android.package-archive', flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
  });
}

/** "MedBuddy 1.1 is ready" sheet; Install downloads it. Failures end in a plain notice, never a crash. */
export async function offer(confirm: (a: Ask) => Promise<boolean>, rel: Release): Promise<void> {
  const mb = rel.size ? ` (${Math.round(rel.size / 1e6)} MB)` : '';
  const go = await confirm({ title: `MedBuddy ${rel.version} is ready`, icon: 'download', confirm: `Install${mb}`, cancel: 'Later',
    message: `${rel.notes.trim().slice(0, 400) || 'A new version is out.'}\n\nYour medicines and history stay as they are.` });
  if (!go) return;
  try {
    await install(rel);
  } catch {
    await confirm({ title: 'Update not downloaded', cancel: null, icon: 'download',
      message: 'Check your internet connection and try again from Profile → Check for updates.' });
  }
}
