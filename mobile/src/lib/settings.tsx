import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';

import { failed } from './failures';
import { setDisplay } from './theme';

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'bedtime';

// Personal preferences, stored on this phone only (single user, no account).
export type Settings = {
  /** Soft crimson glow at the top of each screen, or a flat ground. */
  look: 'glow' | 'flat';
  /** The colour picked for each medicine's token, by medication id (default: theme MED_COLORS by id). */
  medColors: Record<string, string>;
  reminders: boolean;
  /** Ring like an alarm (loud, repeating, over the lock screen) instead of one notification. Needs the dev build. */
  alarm: boolean;
  snoozeMinutes: number;
  /** Ring again this many times, snoozeMinutes apart, when a reminder is not answered (0 = once). */
  ringAgain: number;
  /** One quiet "Did you take it?" note this long after an unanswered dose (0 = off). */
  nudgeMinutes: number;
  /** Nudges, stock and expiry notes wait until quiet hours end; dose reminders still ring. */
  quiet: { on: boolean; from: string; to: string };
  /** Saturday and Sunday reminders ring this many minutes later; the dose keeps its time. */
  weekendShift: number;
  /** Notifications show the medicine's name on the lock screen. */
  lockScreenNames: boolean;
  haptics: boolean;
  /** Settings → Text size: multiplies every font size in the app (1 = the design's sizes). */
  textScale: number;
  bold: boolean;
  reduceMotion: boolean;
  homeView: 'next' | 'today';
  meals: Record<Meal, string>;
  /** "Before food" is this many minutes before a meal, "after food" this many after. */
  beforeMinutes: number;
  afterMinutes: number;
  clock24: boolean;
  /** 0 = Sunday, 1 = Monday. */
  weekStart: 0 | 1;
  dateNumeric: boolean;
  /** Notify when a pack has this many doses left (0 = off). */
  lowStock: number;
  /** Notify this many days before a medicine expires (0 = off). */
  expiryDays: number;
  appLock: boolean;
  /** Seconds in the background before the app asks to unlock again. */
  lockAfter: number;
  hideInRecents: boolean;
  /** Ask GitHub once a day whether a newer MedBuddy is out (the standard APK only). */
  updateCheck: boolean;
};

export const DEFAULTS: Settings = {
  look: 'glow', medColors: {}, reminders: true, alarm: true, snoozeMinutes: 10, haptics: true, textScale: 1,
  ringAgain: 2, nudgeMinutes: 30, quiet: { on: false, from: '22:00', to: '07:00' }, weekendShift: 0, lockScreenNames: true,
  bold: false, reduceMotion: false, homeView: 'next',
  meals: { breakfast: '08:30', lunch: '13:30', dinner: '20:30', bedtime: '22:30' }, beforeMinutes: 30, afterMinutes: 30,
  clock24: true, weekStart: 1, dateNumeric: false, lowStock: 5, expiryDays: 30,
  appLock: false, lockAfter: 60, hideInRecents: false, updateCheck: true,
};
const KEY = 'medbuddy.settings.v1';
/** When "Back up your data" last made a file (YYYY-MM-DD). */
export const BACKUP_KEY = 'medbuddy.lastBackup';

/** Read outside React (reminders.ts). Bad or missing JSON falls back to the defaults. */
export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

/** Settings → Delete all my data also forgets these preferences. */
export const clearSettings = () => AsyncStorage.removeItem(KEY);

const Ctx = createContext<{ settings: Settings; loaded: boolean; update: (p: Partial<Settings>) => Promise<void>; reset: () => void }>({
  settings: DEFAULTS, loaded: false, update: async () => {}, reset: () => {},
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    loadSettings().then((s) => { setSettings(s); setLoaded(true); });
  }, []);
  setDisplay(settings); // time and date formats read outside React (theme.ts formatters)
  /** Resolves once saved, so callers can act on the stored value (reminders re-read it). */
  const update = async (p: Partial<Settings>) => {
    const next = { ...settings, ...p };
    setSettings(next);
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
      delete failed.settings;
    } catch (e) {
      failed.settings = true;
      console.warn('Settings not saved', e);
    }
  };
  return <Ctx.Provider value={{ settings, loaded, update, reset: () => setSettings(DEFAULTS) }}>{children}</Ctx.Provider>;
}

export const useSettings = () => useContext(Ctx);
