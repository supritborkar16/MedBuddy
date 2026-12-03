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
};

export const DEFAULTS: Settings = {
  name: '', avatarColor: '#FF6B5E', appearance: 'system', reminders: true, snoozeMinutes: 10, haptics: true,
};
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
