import { useColorScheme } from 'react-native';

import type { Outcome } from './api';

// Colours from design/medbuddy-concept.html (Apple Health grouped-list language).
const light = {
  bg: '#F2F2F7', card: '#FFFFFF', fg: '#000000', fg2: 'rgba(60,60,67,0.62)', fg3: 'rgba(60,60,67,0.32)',
  sep: 'rgba(60,60,67,0.16)', fill: 'rgba(118,118,128,0.12)',
  med: '#2FA8C4', medSoft: 'rgba(47,168,196,0.14)', red: '#FF3B30', redSoft: 'rgba(255,59,48,0.12)',
  orange: '#F28A00', orangeSoft: 'rgba(255,149,0,0.14)', green: '#28B54C', greenSoft: 'rgba(52,199,89,0.14)',
  gray: '#8E8E93', graySoft: 'rgba(142,142,147,0.16)', blue: '#007AFF',
};
const dark: typeof light = {
  bg: '#000000', card: '#1C1C1E', fg: '#FFFFFF', fg2: 'rgba(235,235,245,0.62)', fg3: 'rgba(235,235,245,0.3)',
  sep: 'rgba(84,84,88,0.55)', fill: 'rgba(118,118,128,0.26)',
  med: '#4CCBE6', medSoft: 'rgba(76,203,230,0.18)', red: '#FF453A', redSoft: 'rgba(255,69,58,0.2)',
  orange: '#FF9F0A', orangeSoft: 'rgba(255,159,10,0.2)', green: '#30D158', greenSoft: 'rgba(48,209,88,0.2)',
  gray: '#98989D', graySoft: 'rgba(152,152,157,0.22)', blue: '#0A84FF',
};
export type Colors = typeof light;

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

// Never "safe": three outcomes only.
export const OUTCOME_LABEL: Record<Outcome, string> = {
  INTERACTION_FOUND: 'Interaction found',
  NO_INTERACTION_FOUND_IN_CHECKED_SOURCES: 'No interaction found in checked sources',
  UNABLE_TO_ASSESS: 'Unable to assess',
};

export function outcomeColor(c: Colors, o: Outcome | null) {
  return o === 'INTERACTION_FOUND' ? c.red : o === 'UNABLE_TO_ASSESS' ? c.gray : c.green;
}

export function severityColor(c: Colors, s: string) {
  return s === 'major' ? c.red : s === 'moderate' ? c.orange : c.gray;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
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
