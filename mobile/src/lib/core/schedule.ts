/** Deterministic dose schedule (ported from the old server's schedule.py, deleted in offline Phase 6): expand daily times into doses, merge logs,
 * derive missed. Uses the phone's own time zone. No AI. */
import type { Adherence, Dose, Medication, Product } from '../api';

export const MISSED_AFTER_MS = 2 * 60 * 60 * 1000;
export const EXPIRY_SOON_DAYS = 30;

const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0');

/** Local calendar day, YYYY-MM-DD. */
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** ISO 8601 in local time with its offset, as Python's isoformat(): 2026-12-03T08:00:00+05:30. */
export function isoLocal(d: Date): string {
  const off = -d.getTimezoneOffset();
  const ms = d.getMilliseconds() ? `.${pad(d.getMilliseconds(), 3)}` : '';
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${ms}`
    + `${off < 0 ? '-' : '+'}${pad(Math.trunc(off / 60))}:${pad(off % 60)}`;
}

/** The local moment of HH:MM on a YYYY-MM-DD day. */
export function atTime(day: string, hhmm: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, h, mi);
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + n));
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.UTC(...ymdParts(to)) - Date.UTC(...ymdParts(from))) / 86400000);
}

function ymdParts(day: string): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [y, m - 1, d];
}

export type MedRow = {
  id: number; product: Product; start_date: string; end_date: string | null; times: string[]; dose_text: string | null;
};
export type LogRow = {
  medication_id: number; scheduled_for: string; status: 'taken' | 'skipped' | 'snoozed';
  snoozed_until: string | null; logged_at: string;
};

export const activeOn = (m: MedRow, day: string) => m.start_date <= day && (m.end_date === null || day <= m.end_date);

export function amount(i: Product['ingredients'][number]): string {
  return i.amount !== null && i.unit !== 'part' ? `${Number(i.amount)} ${i.unit}` : '';
}

/** Every scheduled dose from start..end (inclusive days) with status taken|skipped|snoozed|missed|pending. */
export function doses(meds: MedRow[], logs: LogRow[], start: string, end: string, now: Date): Dose[] {
  // Keyed by instant, so a log matches its dose whatever offset it was written with.
  const byKey = new Map(logs.map((l) => [`${l.medication_id}@${Date.parse(l.scheduled_for)}`, l]));
  const out: (Dose & { at: number })[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) {
    for (const m of meds) {
      if (!activeOn(m, day)) continue;
      for (const hhmm of m.times) {
        const at = atTime(day, hhmm);
        const log = byKey.get(`${m.id}@${at.getTime()}`);
        let status: Dose['status'] = log ? log.status : 'pending';
        const lateFrom = (log?.status === 'snoozed' && log.snoozed_until ? Date.parse(log.snoozed_until) : at.getTime())
          + MISSED_AFTER_MS;
        if ((status === 'pending' || status === 'snoozed') && now.getTime() > lateFrom) status = 'missed';
        out.push({
          at: at.getTime(), medication_id: m.id, brand_name: m.product.brand_name, dosage_form: m.product.dosage_form,
          dose_text: m.dose_text,
          ingredients_text: m.product.ingredients.map((i) => `${i.name} ${amount(i)}`.trim()).join(', '),
          scheduled_for: isoLocal(at), time: hhmm, status,
          snoozed_until: log?.snoozed_until ? isoLocal(new Date(log.snoozed_until)) : null,
          taken_at: status === 'taken' ? isoLocal(new Date(log!.logged_at)) : null,
        });
      }
    }
  }
  out.sort((a, b) => a.at - b.at || (a.brand_name < b.brand_name ? -1 : a.brand_name > b.brand_name ? 1 : 0));
  return out.map(({ at: _, ...d }) => d);
}

/** Share of due doses logged as taken. Pending and snoozed (not yet late) doses don't count. */
export function adherence(ds: Dose[]): Adherence {
  const due = ds.filter((x) => x.status === 'taken' || x.status === 'skipped' || x.status === 'missed');
  const taken = due.filter((x) => x.status === 'taken').length;
  return { taken, due: due.length, percent: due.length ? Math.round((100 * taken) / due.length) : null };
}

export function expiryStatus(expiry: string | null, now: Date): Medication['expiry'] {
  if (!expiry) return { status: 'unknown', days_left: null };
  const left = daysBetween(ymd(now), expiry);
  return { status: left < 0 ? 'expired' : left <= EXPIRY_SOON_DAYS ? 'expires_soon' : 'ok', days_left: left };
}
