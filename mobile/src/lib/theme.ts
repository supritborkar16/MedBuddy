import { DarkTheme } from 'expo-router';
import { TextStyle } from 'react-native';

// "Crimson dark" design system: design/redesign/app.html (approved 8 Dec 2026). Dark only.
// Crimson only where you act, amber for running out or late, mint for taken; everything else is warm ink.
const palette = {
  bg: '#0D0808', sheet: '#1D1313', solid: '#241818',
  card: 'rgba(255,236,228,0.04)', fill: 'rgba(255,236,228,0.06)', fill2: 'rgba(255,236,228,0.11)',
  sep: 'rgba(255,236,228,0.09)', edge: 'rgba(255,236,228,0.14)',
  fg: '#F6ECE7', fg2: '#C4B2AB', fg3: '#A8958E',
  red: '#D63A4A', red2: '#FF6B74', redSoft: 'rgba(214,58,74,0.16)', deep: '#5A0F19', glow: 'rgba(214,58,74,0.38)',
  amber: '#E7A855', amberSoft: 'rgba(231,168,85,0.14)', mint: '#8FD1A4', mintSoft: 'rgba(143,209,164,0.12)',
};
export type Colors = typeof palette;
export type ColorKey = keyof Colors;

export function useColors(): Colors {
  return palette;
}

/** React Navigation theme from our colours, so stack transitions never flash white. */
export function useNavTheme() {
  return { ...DarkTheme, colors: { ...DarkTheme.colors, primary: palette.red, background: palette.bg, card: palette.bg,
    text: palette.fg, border: palette.sep } };
}

/** The crimson fill of the main action and the active tab (top to bottom). */
export const CRIMSON = ['#C02F3E', '#8E1823'] as const;

/** Per-medicine token colours (Settings: "Each medicine has its own colour"). */
export const MED_COLORS = ['#D63A4A', '#E7A855', '#8FD1A4', '#7FB8E0', '#C58BE0', '#E07FA8', '#D9C7A0', '#9AA7B0'];
export function medColor(id: number, chosen?: Record<string, string>) {
  return chosen?.[id] ?? MED_COLORS[id % MED_COLORS.length];
}

/** 4-pt spacing scale. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** Small 14 · card 22 · pills and buttons round. */
export const radius = { sm: 10, md: 14, button: 16, lg: 22, sheet: 28, pill: 999 } as const; // button: soft square, the app's shape for actions and the search box

export const font = {
  regular: 'HostGrotesk_400Regular', medium: 'HostGrotesk_500Medium',
  mono: 'JetBrainsMono_400Regular', monoMedium: 'JetBrainsMono_500Medium',
};
/** Host Grotesk 400/500 only; JetBrains Mono for times, batches and dates. Titles 28, names 15, details 13. */
export const type = {
  hero: { fontFamily: font.medium, fontSize: 56, lineHeight: 60, letterSpacing: -2.6 },
  big: { fontFamily: font.medium, fontSize: 40, lineHeight: 44, letterSpacing: -1.8 },
  title: { fontFamily: font.medium, fontSize: 28, lineHeight: 32, letterSpacing: -0.8 },
  title2: { fontFamily: font.medium, fontSize: 18, lineHeight: 24, letterSpacing: -0.3 },
  headline: { fontFamily: font.medium, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 21 },
  callout: { fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  footnote: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  label: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  mono: { fontFamily: font.mono, fontSize: 13, lineHeight: 18, letterSpacing: -0.2 },
  monoBig: { fontFamily: font.monoMedium, fontSize: 15, lineHeight: 20, letterSpacing: -0.3 },
} satisfies Record<string, TextStyle>;

/** Settings → Text size: grow a text style's size and line height together (other spacing stays). */
export function scaled(style: TextStyle, k: number): TextStyle {
  if (k === 1) return style;
  return { ...style, fontSize: style.fontSize && style.fontSize * k, lineHeight: style.lineHeight && style.lineHeight * k };
}

export const ALERT_LABEL = { NSQ: 'Not of standard quality', SPURIOUS: 'Spurious product', RECALL: 'Recalled' } as const;
export const BATCH_LABEL = {
  ALERT_FOUND: 'Batch alert found',
  NO_ALERT_FOUND_IN_CHECKED_SOURCES: 'No alert found for this batch in checked sources',
  NOT_CHECKED: 'Add the batch number from the pack to check it',
} as const;

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Settings → Time format and Date format; set by SettingsProvider so plain formatters can read them. */
const display = { clock24: true, dateNumeric: false };
export function setDisplay(p: { clock24: boolean; dateNumeric: boolean }) {
  display.clock24 = p.clock24;
  display.dateNumeric = p.dateNumeric;
}
export function fmtDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return display.dateNumeric ? `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}` : `${d} ${MONTHS[m - 1]} ${y}`;
}
/** A stored "HH:MM" as the user reads times: 24-hour as is, or "8:30 AM". */
export function clock(hhmm: string) {
  return display.clock24 ? hhmm : fmtTime(hhmm);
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
