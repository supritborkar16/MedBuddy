import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Appearance } from 'react-native';

// Personal preferences, stored on this phone only (single user, no account).
export type Settings = {
  name: string;
  avatarColor: string;
  appearance: 'system' | 'light' | 'dark';
  reminders: boolean;
  snoozeMinutes: number;
  haptics: boolean;
  /** Reminder-time chips offered when adding a medicine ("HH:MM", sorted). Suggestions only: nothing is pre-selected. */
  reminderPresets: string[];
  /** Times picked with "Other time", newest first, at most RECENT_MAX; shown as extra chips until removed. */
  recentTimes: string[];
};

export const DEFAULTS: Settings = {
  name: '', avatarColor: '#FF6B5E', appearance: 'system', reminders: true, snoozeMinutes: 10, haptics: true,
  reminderPresets: ['08:00', '14:00', '21:00'], recentTimes: [],
};
export const RECENT_MAX = 4;

/** Chips for the add form: presets + recently used + this medicine's own times, unique and sorted. */
export function timeChips(s: Settings, own: string[]) {
  return [...new Set([...s.reminderPresets, ...s.recentTimes, ...own])].sort();
}

/** Remember a custom time (unless it already is a preset), newest first, capped. */
export function withRecent(s: Settings, t: string): string[] {
  return s.reminderPresets.includes(t) ? s.recentTimes : [t, ...s.recentTimes.filter((x) => x !== t)].slice(0, RECENT_MAX);
}
const KEY = 'medbuddy.settings.v1';

/** Read outside React (reminders.ts). Bad or missing JSON falls back to the defaults. */
export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

function applyAppearance(a: Settings['appearance']) {
  Appearance.setColorScheme(a === 'system' ? 'unspecified' : a);
}

const Ctx = createContext<{ settings: Settings; update: (p: Partial<Settings>) => Promise<void> }>({
  settings: DEFAULTS, update: async () => {},
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(DEFAULTS);
  useEffect(() => {
    loadSettings().then((s) => { setSettings(s); applyAppearance(s.appearance); });
  }, []);
  /** Resolves once saved, so callers can act on the stored value (reminders re-read it). */
  const update = async (p: Partial<Settings>) => {
    const next = { ...settings, ...p };
    setSettings(next);
    if (p.appearance) applyAppearance(p.appearance);
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
    } catch (e) {
      console.warn('Settings not saved', e);
    }
  };
  return <Ctx.Provider value={{ settings, update }}>{children}</Ctx.Provider>;
}

export const useSettings = () => useContext(Ctx);

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length ? (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() : '';
}
