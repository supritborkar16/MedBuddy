/** The on-phone twin of every api.* call (ported from the old server's main.py, deleted in offline Phase 6): same names, same shapes, same rules.
 * catalogue.db is read-only; personal.db holds what the user typed. Errors are DataError with the old HTTP status. */
import type {
  JournalInput, Medication, MedicationInput, Product, Summary, Timeline, TimelineEvent,
} from '../api';
import { ALERT_FOUND, checkBatch } from '../core/batches.ts';
import { normalise, products, search as searchProducts, unlistedOut } from '../core/matching.ts';
import {
  activeOn, addDays, adherence, amount, doses as expand, expiryStatus, isoLocal, type LogRow, type MedRow, ymd,
} from '../core/schedule.ts';
import { DataError, type Db, type Row } from './sql.ts';

export type Ctx = { cat: Db; me: Db; now: () => Date };

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ['visit', 'lab', 'pharmacy', 'note'];
export const EXPORT_FORMAT = 'medbuddy-export';

// ---- validation (the old API's pydantic rules) ----
function text(v: unknown, max: number, field: string, required = false): string | null {
  if (v === undefined || v === null) {
    if (required) throw new DataError(422, `${field} is required`);
    return null;
  }
  if (typeof v !== 'string') throw new DataError(422, `${field} must be text`);
  const s = v.trim();
  if (required && !s) throw new DataError(422, `${field} is required`);
  if (s.length > max) throw new DataError(422, `${field} is longer than ${max} characters`);
  return s;
}

function times(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 8 || !v.every((t) => typeof t === 'string' && HHMM.test(t))) {
    throw new DataError(422, 'Times must be up to 8 values like 08:00');
  }
  return [...new Set(v as string[])].sort();
}

function day(v: unknown, field: string): string | null {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || !DAY.test(v) || Number.isNaN(Date.parse(v))) throw new DataError(422, `${field} must be a date`);
  return v;
}

function count(v: unknown): number | null {
  if (v === undefined || v === null) return null;
  if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 10000) throw new DataError(422, 'Doses left must be 0 to 10000');
  return v as number;
}

// ---- rows out ----
type MedDb = Row; // a medication row as stored: product and times are JSON text
const medRow = (m: MedDb) => ({ ...m, product: JSON.parse(m.product), times: JSON.parse(m.times) }) as MedRow & Row;

async function medOut(c: Ctx, m: MedDb): Promise<Medication> {
  const r = medRow(m);
  return {
    id: r.id, product: r.product, status: r.status, start_date: r.start_date, end_date: r.end_date,
    batch_no: r.batch_no, expiry_date: r.expiry_date, expiry: expiryStatus(r.expiry_date, c.now()),
    dose_text: r.dose_text, times: r.times, doses_left: r.doses_left,
    batch_check: await checkBatch(c.cat, r.search_name, r.batch_no),
  };
}

async function med(c: Ctx, id: number): Promise<MedDb> {
  const m = await c.me.get<MedDb>('SELECT * FROM medication WHERE id = ?', [id]);
  if (!m) throw new DataError(404, 'Medication not found');
  return m;
}

const activeMeds = (c: Ctx) => c.me.all<MedDb>("SELECT * FROM medication WHERE status = 'active' ORDER BY id");

async function logs(c: Ctx, start: string, end: string): Promise<LogRow[]> {
  // Stored with the offset of the day they were written; a day's margin each side covers any zone.
  return c.me.all('SELECT * FROM dose_log WHERE scheduled_for >= ? AND scheduled_for < ?', [addDays(start, -1), addDays(end, 2)]);
}

async function dosesFor(c: Ctx, start: string, end: string, meds?: MedDb[]) {
  const ms = (meds ?? await c.me.all<MedDb>('SELECT * FROM medication')).map(medRow);
  return expand(ms, await logs(c, start, end), start, end, c.now());
}

const productKey = (p: Product) => [p.brand_name, p.dosage_form, p.route, p.manufacturer ?? ''].join('|');

// ---- products ----
export const search = (c: Ctx, q: string) => searchProducts(c.cat, c.me, (q ?? '').slice(0, 100));

export async function product(c: Ctx, id: number): Promise<Product> {
  const p = (await products(c.cat, c.me, [id])).get(id);
  if (!p) throw new DataError(404, 'Product not found');
  return p;
}

/** "Not listed": stored exactly as typed from the strip, UNVERIFIED. Never guessed or linked to ingredients. */
export async function unlisted(c: Ctx, body: { brand_name: string; composition_text: string; dosage_form?: string; route?: string }) {
  const brand = text(body.brand_name, 200, 'Brand name', true)!;
  const comp = text(body.composition_text, 2000, 'Composition', true)!;
  const { lastInsertRowId } = await c.me.run(
    'INSERT INTO unlisted_product (brand_name, search_name, dosage_form, route, composition_text, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [brand, normalise(brand), text(body.dosage_form, 50, 'Form') || 'other', text(body.route, 50, 'Route') || 'oral',
      comp, isoLocal(c.now())]);
  return product(c, -lastInsertRowId);
}

export async function sources(c: Ctx) {
  return c.cat.all<{ source: string; version: string; imported_at: string; licence_note: string }>(
    'SELECT source, version, imported_at, licence_note FROM dataset_version ORDER BY id');
}

export async function batchCheck(c: Ctx, productId: number, batchNo: string) {
  return checkBatch(c.cat, normalise((await product(c, productId)).brand_name), text(batchNo, 50, 'Batch number'));
}

// ---- medications ----
export async function medications(c: Ctx, status: 'active' | 'stopped' | 'all' = 'active'): Promise<Medication[]> {
  const rows = await c.me.all<MedDb>(
    `SELECT * FROM medication ${status === 'all' ? '' : 'WHERE status = ?'} ORDER BY start_date DESC, id DESC`,
    status === 'all' ? [] : [status]);
  return Promise.all(rows.map((m) => medOut(c, m)));
}

export async function addMedication(c: Ctx, body: MedicationInput & { start_date?: string | null }): Promise<Medication> {
  const t = times(body.times);
  const p = await product(c, body.product_id);
  const key = productKey(p);
  if ((await activeMeds(c)).some((m) => m.product_key === key)) {
    throw new DataError(409, `${p.brand_name} is already in your current medicines`);
  }
  const { lastInsertRowId } = await c.me.run(
    `INSERT INTO medication (product_id, product_key, search_name, product, status, start_date, batch_no, expiry_date,
       dose_text, times, doses_left, created_at) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?)`,
    [p.id, key, normalise(p.brand_name), JSON.stringify(p), day(body.start_date, 'Start date') ?? ymd(c.now()),
      text(body.batch_no, 50, 'Batch number'), day(body.expiry_date, 'Expiry date'), text(body.dose_text, 100, 'Dose'),
      JSON.stringify(t), count(body.doses_left), isoLocal(c.now())]);
  return medOut(c, await med(c, lastInsertRowId));
}

export async function updateMedication(c: Ctx, id: number, body: Partial<MedicationInput>): Promise<Medication> {
  await med(c, id);
  const set: Record<string, unknown> = {};
  if ('dose_text' in body) set.dose_text = text(body.dose_text, 100, 'Dose');
  if ('times' in body) set.times = JSON.stringify(times(body.times));
  if ('batch_no' in body) set.batch_no = text(body.batch_no, 50, 'Batch number');
  if ('expiry_date' in body) set.expiry_date = day(body.expiry_date, 'Expiry date');
  if ('doses_left' in body) set.doses_left = count(body.doses_left);
  const keys = Object.keys(set);
  if (keys.length) {
    await c.me.run(`UPDATE medication SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
      [...(Object.values(set) as (string | number | null)[]), id]);
  }
  return medOut(c, await med(c, id));
}

export async function stopMedication(c: Ctx, id: number): Promise<Medication> {
  const m = await med(c, id);
  if (m.status !== 'stopped') {
    await c.me.run("UPDATE medication SET status = 'stopped', end_date = ? WHERE id = ?", [ymd(c.now()), id]);
  }
  return medOut(c, await med(c, id));
}

/** Remove a medicine added by mistake: its dose logs go with it (FK cascade) and so do its timeline entries. */
export async function deleteMedication(c: Ctx, id: number): Promise<null> {
  await med(c, id);
  await c.me.run('DELETE FROM medication WHERE id = ?', [id]);
  return null;
}

// ---- doses ----
export const doses = (c: Ctx, d?: string) => {
  const dd = day(d, 'Day') ?? ymd(c.now());
  return dosesFor(c, dd, dd);
};

export async function logDose(c: Ctx, body: {
  medication_id: number; scheduled_for: string; status: 'taken' | 'skipped' | 'snoozed'; snooze_minutes?: number; taken_at?: string;
}) {
  const m = medRow(await med(c, body.medication_id));
  const at = new Date(body.scheduled_for);
  if (Number.isNaN(at.getTime())) throw new DataError(422, 'scheduled_for must be a date and time');
  if (!['taken', 'skipped', 'snoozed'].includes(body.status)) throw new DataError(422, 'Unknown dose status');
  const snooze = body.snooze_minutes ?? 10;
  if (!Number.isInteger(snooze) || snooze < 1 || snooze > 120) throw new DataError(422, 'Snooze must be 1 to 120 minutes');
  const atDay = ymd(at), hhmm = isoLocal(at).slice(11, 16), now = c.now();
  if (!activeOn(m, atDay) || !m.times.includes(hhmm)) throw new DataError(422, 'No such scheduled dose');
  if (atDay > ymd(now)) throw new DataError(422, "Cannot log a future day's dose");
  const takenAt = body.taken_at ? new Date(body.taken_at) : null;
  if (takenAt && (Number.isNaN(takenAt.getTime()) || body.status !== 'taken' || takenAt > now)) {
    throw new DataError(422, 'A taken time must be for a taken dose and not in the future');
  }
  const key = isoLocal(at);
  const old = (await c.me.all<LogRow>('SELECT * FROM dose_log WHERE medication_id = ?', [m.id]))
    .find((l) => Date.parse(l.scheduled_for) === at.getTime());
  await c.me.tx(async () => {
    if (m.doses_left !== null && (old?.status === 'taken') !== (body.status === 'taken')) {
      // The pack count follows "taken": down when taken, back up when undone; never below zero.
      await c.me.run('UPDATE medication SET doses_left = max(0, doses_left + ?) WHERE id = ?', [body.status === 'taken' ? -1 : 1, m.id]);
    }
    const snoozedUntil = body.status === 'snoozed' ? isoLocal(new Date(now.getTime() + snooze * 60000)) : null;
    const loggedAt = isoLocal(takenAt ?? now);
    if (old) {
      await c.me.run('UPDATE dose_log SET status = ?, snoozed_until = ?, logged_at = ? WHERE medication_id = ? AND scheduled_for = ?',
        [body.status, snoozedUntil, loggedAt, m.id, old.scheduled_for]);
    } else {
      await c.me.run('INSERT INTO dose_log (medication_id, scheduled_for, status, snoozed_until, logged_at) VALUES (?, ?, ?, ?, ?)',
        [m.id, key, body.status, snoozedUntil, loggedAt]);
    }
  });
  return (await dosesFor(c, atDay, atDay, [await med(c, m.id)])).find((x) => x.scheduled_for === key)!;
}

// ---- summary & timeline ----
export async function summary(c: Ctx): Promise<Summary> {
  const today = ymd(c.now());
  const meds = await activeMeds(c);
  const todays = await dosesFor(c, today, today, meds);
  const week = await dosesFor(c, addDays(today, -6), today);
  const upcoming = todays.filter((d) => d.status === 'pending' || d.status === 'snoozed');
  const expiring = meds.filter((m) => m.expiry_date).sort((a, b) => (a.expiry_date < b.expiry_date ? -1 : a.expiry_date > b.expiry_date ? 1 : 0));
  const batchAlerts: Summary['batch_alerts'] = [];
  for (const m of meds) {
    const b = await checkBatch(c.cat, m.search_name, m.batch_no);
    if (b.status === ALERT_FOUND) {
      batchAlerts.push({ medication_id: m.id, brand_name: JSON.parse(m.product).brand_name, batch_no: m.batch_no, alerts: b.alerts });
    }
  }
  const e = expiring[0];
  return {
    date: today, doses: todays, taken_today: todays.filter((d) => d.status === 'taken').length, total_today: todays.length,
    next_dose: upcoming[0] ?? null,
    expiry: e ? { ...expiryStatus(e.expiry_date, c.now()), medication_id: e.id, brand_name: JSON.parse(e.product).brand_name,
      batch_no: e.batch_no, expiry_date: e.expiry_date } : null,
    adherence_7d: adherence(week), medication_count: meds.length, batch_alerts: batchAlerts,
  };
}

export async function timeline(c: Ctx, days = 7): Promise<Timeline> {
  if (!Number.isInteger(days) || days < 1 || days > 180) throw new DataError(422, 'Days must be 1 to 180');
  const today = ymd(c.now());
  const start = addDays(today, -(days - 1));
  const all = await c.me.all<MedDb>('SELECT * FROM medication');
  const ds = await dosesFor(c, start, today, all);
  const byDay = Array.from({ length: days }, (_, i) => {
    const d = addDays(start, i);
    const dayDoses = ds.filter((x) => x.scheduled_for.slice(0, 10) === d);
    return { date: d, scheduled: dayDoses.length, taken: dayDoses.filter((x) => x.status === 'taken').length,
      missed: dayDoses.filter((x) => x.status === 'missed').length };
  });
  const ev = (date: string, kind: TimelineEvent['kind'], title: string, kw: Partial<TimelineEvent> = {}): TimelineEvent => ({
    date, kind, title, subtitle: null, detail: null, time: null, place: null, medication_id: null, journal_id: null, ...kw,
  });
  const events: TimelineEvent[] = [];
  for (const m of all.map(medRow)) {
    const ings = m.product.ingredients.map((i) => `${i.name} ${amount(i)}`.trim()).join(' + ') || m.product.composition_text;
    events.push(ev(m.start_date, 'added', `Added ${m.product.brand_name}`, { detail: ings, medication_id: m.id }));
    if (m.end_date) events.push(ev(m.end_date, 'stopped', `Finished ${m.product.brand_name}`, { detail: ings, medication_id: m.id }));
  }
  const missed = new Map<string, { d: string; mid: number; brand: string; n: number }>();
  for (const x of ds.filter((y) => y.status === 'missed')) {
    const k = `${x.scheduled_for.slice(0, 10)}|${x.medication_id}`;
    const v = missed.get(k) ?? { d: x.scheduled_for.slice(0, 10), mid: x.medication_id, brand: x.brand_name, n: 0 };
    v.n += 1;
    missed.set(k, v);
  }
  for (const { d, mid, brand, n } of missed.values()) {
    events.push(ev(d, 'missed', `Missed ${n} dose${n > 1 ? 's' : ''}`, { subtitle: brand, medication_id: mid }));
  }
  for (const j of await c.me.all('SELECT * FROM journal_event')) {
    events.push(ev(j.event_date, j.kind, j.title, { detail: j.details, time: j.event_time, place: j.place, journal_id: j.id }));
  }
  // Newest first; on one day and time, journal and other entries before "missed" (the server's reverse sort).
  const sortKey = (e: TimelineEvent) => [e.date, e.time ?? '', e.kind !== 'missed' ? 1 : 0] as const;
  events.sort((a, b) => {
    const ka = sortKey(a), kb = sortKey(b);
    return ka[0] !== kb[0] ? (ka[0] < kb[0] ? 1 : -1) : ka[1] !== kb[1] ? (ka[1] < kb[1] ? 1 : -1) : kb[2] - ka[2];
  });
  const current = [];
  for (const m of all.filter((x) => x.status === 'active')) {
    current.push({ ...(await medOut(c, m)), adherence: adherence(ds.filter((x) => x.medication_id === m.id)) });
  }
  return { start, end: today, by_day: byDay, overall: adherence(ds), current, events: events.slice(0, 200) };
}

// ---- health journal ----
function journalIn(c: Ctx, body: JournalInput) {
  if (!KINDS.includes(body.kind)) throw new DataError(422, 'Unknown journal kind');
  const eventDate = day(body.event_date, 'Date');
  if (!eventDate) throw new DataError(422, 'Date is required');
  if (eventDate > ymd(c.now())) {
    throw new DataError(422, 'The journal records what already happened; pick today or an earlier date');
  }
  if (body.event_time != null && !HHMM.test(body.event_time)) throw new DataError(422, 'Time must be like 17:30');
  return {
    kind: body.kind, event_date: eventDate, event_time: body.event_time ?? null, title: text(body.title, 200, 'Title', true)!,
    place: text(body.place, 200, 'Place') || null, details: text(body.details, 2000, 'Details') || null,
  };
}

export async function addJournal(c: Ctx, body: JournalInput) {
  const j = journalIn(c, body);
  const { lastInsertRowId } = await c.me.run(
    'INSERT INTO journal_event (kind, event_date, event_time, title, place, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [j.kind, j.event_date, j.event_time, j.title, j.place, j.details, isoLocal(c.now())]);
  return { id: lastInsertRowId, ...j };
}

export async function deleteJournal(c: Ctx, id: number): Promise<null> {
  const { changes } = await c.me.run('DELETE FROM journal_event WHERE id = ?', [id]);
  if (!changes) throw new DataError(404, 'Journal entry not found');
  return null;
}

// ---- your data: export, restore, delete everything ----
/** Everything personal, as one medbuddy-export v1 file (also the backup that restore() reads). */
export async function exportAll(c: Ctx) {
  const logRows = await c.me.all<LogRow & { medication_id: number }>('SELECT * FROM dose_log ORDER BY scheduled_for');
  const meds = (await c.me.all<MedDb>('SELECT * FROM medication ORDER BY id')).map(medRow).map((m) => ({
    product: { id: m.product.id, brand_name: m.product.brand_name, dosage_form: m.product.dosage_form, route: m.product.route,
      manufacturer: m.product.manufacturer, composition_text: m.product.composition_text, user_added: m.product.id < 0 },
    status: m.status, start_date: m.start_date, end_date: m.end_date, batch_no: m.batch_no, expiry_date: m.expiry_date,
    dose_text: m.dose_text, times: m.times, doses_left: m.doses_left,
    doses: logRows.filter((d) => d.medication_id === m.id).map((d) => ({
      scheduled_for: d.scheduled_for, status: d.status, snoozed_until: d.snoozed_until, logged_at: d.logged_at })),
  }));
  const journal = (await c.me.all('SELECT * FROM journal_event ORDER BY id')).map((j) => ({
    kind: j.kind, event_date: j.event_date, event_time: j.event_time, title: j.title, place: j.place, details: j.details }));
  return { format: EXPORT_FORMAT as 'medbuddy-export', version: 1, exported_at: isoLocal(c.now()), medications: meds, journal };
}

async function wipe(c: Ctx) {
  await c.me.exec('DELETE FROM dose_log; DELETE FROM medication; DELETE FROM journal_event; DELETE FROM unlisted_product;');
}

/** Settings → Delete all my data: medicines, dose logs, journal and "Not listed" entries. The catalogue stays. */
export async function deleteAll(c: Ctx): Promise<null> {
  await c.me.tx(() => wipe(c));
  return null;
}

type ExportProduct = { id: number; brand_name: string; dosage_form: string; route: string; manufacturer?: string | null;
  composition_text?: string | null; user_added?: boolean };

/** The same catalogue entry if it is still there; a typed-in entry comes back as typed. Never a look-alike guess:
 * a backup's catalogue id may come from an older catalogue, so it must also carry the same brand, form and route,
 * else the one product with exactly that brand, form and route (and maker, when the backup has one) is used. */
async function restoreProduct(c: Ctx, p: ExportProduct): Promise<Product | null> {
  if (p.user_added) {
    const brand = text(p.brand_name, 200, 'Brand name', true)!;
    const found = await c.me.get('SELECT * FROM unlisted_product WHERE brand_name = ? AND dosage_form = ? AND route = ?',
      [brand, p.dosage_form, p.route]);
    if (found) return unlistedOut(found);
    const { lastInsertRowId } = await c.me.run(
      'INSERT INTO unlisted_product (brand_name, search_name, dosage_form, route, composition_text, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [brand, normalise(brand), p.dosage_form, p.route, p.composition_text ?? null, isoLocal(c.now())]);
    return product(c, -lastInsertRowId);
  }
  const same = (x?: Product) => x && x.brand_name === p.brand_name && x.dosage_form === p.dosage_form && x.route === p.route;
  const byId = p.id > 0 ? (await products(c.cat, c.me, [p.id])).get(p.id) : undefined;
  if (same(byId)) return byId!;
  const rows = await c.cat.all<{ id: number }>(
    `SELECT id FROM product WHERE brand_name = ? AND dosage_form = ? AND route = ?${p.manufacturer ? ' AND manufacturer = ?' : ''} LIMIT 2`,
    [p.brand_name, p.dosage_form, p.route, ...(p.manufacturer ? [p.manufacturer] : [])]);
  return rows.length === 1 ? product(c, rows[0].id) : null;
}

/** Restore a backup: replaces everything personal with the file's contents, in one transaction. */
export async function restore(c: Ctx, body: any) {
  if (body?.format !== EXPORT_FORMAT || (body.version ?? 1) !== 1) throw new DataError(422, 'This is not a MedBuddy backup file');
  const meds: any[] = body.medications ?? [];
  const journal = (body.journal ?? []).map((j: JournalInput) => journalIn(c, j));
  return c.me.tx(async () => {
    await wipe(c);
    const skipped: string[] = [];
    let n = 0;
    for (const em of meds) {
      if (!['active', 'stopped'].includes(em.status)) throw new DataError(422, 'Unknown medication status');
      const p = await restoreProduct(c, em.product);
      if (!p) {
        skipped.push(em.product.brand_name);
        continue;
      }
      const { lastInsertRowId: mid } = await c.me.run(
        `INSERT INTO medication (product_id, product_key, search_name, product, status, start_date, end_date, batch_no,
           expiry_date, dose_text, times, doses_left, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [p.id, productKey(p), normalise(p.brand_name), JSON.stringify(p), em.status, day(em.start_date, 'Start date'),
          day(em.end_date, 'End date'), text(em.batch_no, 50, 'Batch number'), day(em.expiry_date, 'Expiry date'),
          text(em.dose_text, 100, 'Dose'), JSON.stringify(times(em.times)), count(em.doses_left), isoLocal(c.now())]);
      for (const d of em.doses ?? []) {
        await c.me.run('INSERT INTO dose_log (medication_id, scheduled_for, status, snoozed_until, logged_at) VALUES (?, ?, ?, ?, ?)',
          [mid, d.scheduled_for, d.status, d.snoozed_until ?? null, d.logged_at]);
      }
      n += 1;
    }
    for (const j of journal) {
      await c.me.run('INSERT INTO journal_event (kind, event_date, event_time, title, place, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [j.kind, j.event_date, j.event_time, j.title, j.place, j.details, isoLocal(c.now())]);
    }
    return { medications: n, journal: journal.length, skipped };
  });
}
