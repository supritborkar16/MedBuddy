import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';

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
  haptics: boolean;
  /** Settings → Text size: multiplies every font size in the app (1 = the design's sizes). */
  textScale: number;
};

export const DEFAULTS: Settings = {
  look: 'glow', medColors: {}, reminders: true, alarm: true, snoozeMinutes: 10, haptics: true, textScale: 1,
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

const Ctx = createContext<{ settings: Settings; update: (p: Partial<Settings>) => Promise<void> }>({
  settings: DEFAULTS, update: async () => {},
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(DEFAULTS);
  useEffect(() => {
    loadSettings().then(setSettings);
  }, []);
  /** Resolves once saved, so callers can act on the stored value (reminders re-read it). */
  const update = async (p: Partial<Settings>) => {
    const next = { ...settings, ...p };
    setSettings(next);
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
    } catch (e) {
      console.warn('Settings not saved', e);
    }
  };
  return <Ctx.Provider value={{ settings, update }}>{children}</Ctx.Provider>;
}

export const useSettings = () => useContext(Ctx);
