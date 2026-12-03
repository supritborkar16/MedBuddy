import { DarkTheme, DefaultTheme } from 'expo-router';
import { Platform, TextStyle, ViewStyle, useColorScheme } from 'react-native';

import type { Outcome } from './api';

// "Paper & Glass" design system: design/medbuddy-style.md (approved). Cream paper + warm ink, no blue for actions.
// red/orange/green/gray carry medical meaning only; heart/capsule/indigo/taupe/plum are tab and journal tints.
const light = {
  bg: '#F5F3EC', card: '#FFFFFF', fg: '#1F1A17', fg2: 'rgba(31,26,23,0.64)', fg3: 'rgba(31,26,23,0.34)',
  sep: 'rgba(31,26,23,0.10)', fill: 'rgba(31,26,23,0.06)', edge: 'rgba(31,26,23,0.07)',
  accent: '#1F1A17', onAccent: '#FAF9F1', accentSoft: '#EFEBE3',
  red: '#C8322B', redSoft: 'rgba(200,50,43,0.10)', orange: '#A35F00', orangeSoft: 'rgba(212,130,10,0.14)',
  green: '#2E7D4F', greenSoft: 'rgba(46,125,79,0.12)', gray: '#7A746D', graySoft: 'rgba(122,116,109,0.14)',
  heart: '#D9402F', capsule: '#FFFFFF', indigo: '#2E46C6', indigoSoft: 'rgba(46,70,198,0.12)',
  taupe: '#857A73', taupeSoft: 'rgba(133,122,115,0.16)', plum: '#8A4FB5', plumSoft: 'rgba(138,79,181,0.14)',
  segSelected: '#FFFFFF', shadow: '#2A1D18', dark: false,
};
// Warm near-black, never #000: cards are Graphite with a white 8 % edge so they never vanish on OLED.
const dark: typeof light = {
  bg: '#0B0A09', card: '#1A1917', fg: '#F4F1EC', fg2: 'rgba(244,241,236,0.62)', fg3: 'rgba(244,241,236,0.32)',
  sep: 'rgba(255,255,255,0.08)', fill: 'rgba(255,255,255,0.07)', edge: 'rgba(255,255,255,0.09)',
  accent: '#E9E6E1', onAccent: '#161514', accentSoft: 'rgba(255,255,255,0.08)',
  red: '#FF6B5E', redSoft: 'rgba(255,107,94,0.16)', orange: '#F2A541', orangeSoft: 'rgba(242,165,65,0.16)',
  green: '#5BCB8A', greenSoft: 'rgba(91,203,138,0.14)', gray: '#9A948E', graySoft: 'rgba(154,148,142,0.18)',
  heart: '#FF7A69', capsule: '#FFFFFF', indigo: '#8EA2FF', indigoSoft: 'rgba(142,162,255,0.16)',
  taupe: '#C9BEB6', taupeSoft: 'rgba(201,190,182,0.16)', plum: '#C08AE8', plumSoft: 'rgba(192,138,232,0.16)',
  segSelected: '#3A3835', shadow: '#000000', dark: true,
};
export type Colors = typeof light;
export type ColorKey = { [K in keyof Colors]: Colors[K] extends string ? K : never }[keyof Colors];

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

/** React Navigation theme from our colours; without it tabs and headers use light-theme greys on a dark screen. */
export function useNavTheme() {
  const isDark = useColorScheme() === 'dark';
  const c = isDark ? dark : light;
  const base = isDark ? DarkTheme : DefaultTheme;
  return { ...base, colors: { ...base.colors, primary: c.accent, background: c.bg, card: c.card, text: c.fg, border: c.sep } };
}

/** 4-pt spacing scale. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** Facts 8 · inputs 10 · badges 11 · cards 16 · glass bar 30 · buttons, chips, pills = pill. */
export const radius = { sm: 8, md: 10, badge: 11, lg: 16, bar: 30, pill: 999 } as const;

const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });
/** Type scale (system font). Display tracked tight, eyebrows tracked open, numbers tabular. */
export const type = {
  largeTitle: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.6 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.4 },
  title2: { fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.2 },
  stat: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  statSm: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 23 },
  callout: { fontSize: 15, lineHeight: 21 },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  footnote: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  eyebrow: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  mono: { fontSize: 11, lineHeight: 16, fontFamily: mono, letterSpacing: 0.2 },
} satisfies Record<string, TextStyle>;

/** Card elevation: hairline edge everywhere; a soft warm shadow in light mode only (no shadows on black). */
export function elevation(c: Colors, level: 'card' | 'float' = 'card'): ViewStyle {
  const float = level === 'float';
  return {
    borderWidth: 0.5, borderColor: c.edge,
    boxShadow: c.dark ? undefined : float ? '0 10px 24px rgba(42,29,24,0.16)' : '0 2px 6px rgba(42,29,24,0.05)',
  };
}

// Never "safe": three outcomes only.
export const OUTCOME_LABEL: Record<Outcome, string> = {
  INTERACTION_FOUND: 'Interaction found',
  NO_INTERACTION_FOUND_IN_CHECKED_SOURCES: 'No interaction found in checked sources',
  UNABLE_TO_ASSESS: 'Unable to assess',
};

export const ALERT_LABEL = { NSQ: 'Not of standard quality', SPURIOUS: 'Spurious product', RECALL: 'Recalled' } as const;
export const BATCH_LABEL = {
  ALERT_FOUND: 'Batch alert found',
  NO_ALERT_FOUND_IN_CHECKED_SOURCES: 'No alert found for this batch in checked sources',
  NOT_CHECKED: 'Add the batch number from the pack to check it',
} as const;

export function outcomeColor(c: Colors, o: Outcome | null) {
  return o === 'INTERACTION_FOUND' ? c.red : o === 'UNABLE_TO_ASSESS' ? c.gray : c.green;
}

export function severityColor(c: Colors, s: string) {
  return s === 'major' ? c.red : s === 'moderate' ? c.orange : c.gray;
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function fmtDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
/** "Thursday, 3 December" */
export function fmtLongDay(iso: string) {
  const dt = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return `${DAYS[dt.getDay()]}, ${dt.getDate()} ${dt.toLocaleString('en', { month: 'long' })}`;
}
export function lastDayOfMonth(y: number, m: number) {
  return new Date(y, m, 0).getDate(); // m is 1-based; day 0 of the next month
}
/** Packs often print only month/year, stored as that month's last day: show it back as "Mar 2028". */
export function fmtExpiry(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return d === lastDayOfMonth(y, m) ? `${MONTHS[m - 1]} ${y}` : fmtDate(iso);
}
export function fmtTime(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
export function cap(s: string | null) {
  return s ? s[0].toUpperCase() + s.slice(1).replace('_', ' ') : '—';
}
export function amount(a: number | null, unit: string | null) {
  return a == null ? '' : unit === 'part' ? `${a} part${a === 1 ? '' : 's'}` : `${a} ${unit ?? ''}`.trim();
}

function mix(hex: string, to: number, t: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * t));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
/** For #RRGGBB colours only. */
export const lighten = (hex: string, t: number) => mix(hex, 255, t);
export const darken = (hex: string, t: number) => mix(hex, 0, t);
