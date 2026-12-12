// Ported from the old server's tests/test_api.py, test_delete.py and test_journal.py, run against the on-phone layer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as repo from '../src/lib/db/repo.ts';
import { setup, status, type TestCtx } from './helpers.ts';

const pid = async (c: TestCtx, q: string) => (await repo.search(c, q))[0].id;
const add = async (c: TestCtx, q: string, kw: Record<string, unknown> = {}) =>
  repo.addMedication(c, { product_id: await pid(c, q), ...kw });

test('add returns the medication and no checker fields', async () => {
  const c = await setup();
  const m = await add(c, 'Combiflam');
  assert.equal(m.product.brand_name, 'Combiflam');
  assert.equal(m.status, 'active');
  assert.ok(!('check' in m) && !('check_outcome' in m));
});

test('cannot add the same product twice', async () => {
  const c = await setup();
  await add(c, 'Dolo 650');
  assert.equal(await status(add(c, 'Dolo 650')), 409);
});

test('Not listed product can be added as UNVERIFIED', async () => {
  const c = await setup();
  const p = await repo.unlisted(c, { brand_name: 'Local Pain Relief', composition_text: 'Ibuprofen 400 mg, Paracetamol 325 mg' });
  assert.equal(p.verification_status, 'UNVERIFIED');
  assert.equal((await repo.addMedication(c, { product_id: p.id })).product.composition_text, 'Ibuprofen 400 mg, Paracetamol 325 mg');
});

test('input validation', async () => {
  const c = await setup();
  assert.equal(await status(repo.unlisted(c, { brand_name: ' ', composition_text: 'x' })), 422);
  assert.equal(await status(repo.addMedication(c, { product_id: 1, times: ['25:00'] })), 422);
  assert.equal(await status(repo.addMedication(c, { product_id: 10 ** 6 })), 404);
});

test('doses taken, snoozed, missed', async () => {
  const c = await setup();
  c.clock('2026-12-03 07:00');
  const m = await add(c, 'Telma 40', { times: ['08:00', '20:00'], dose_text: '1 tablet' });
  const m2 = await add(c, 'Glycomet 500', { times: ['14:00'] });
  c.clock('2026-12-03 09:00');
  const ds = await repo.doses(c);
  assert.deepEqual(ds.map((d) => [d.time, d.status]), [['08:00', 'pending'], ['14:00', 'pending'], ['20:00', 'pending']]);
  assert.equal((await repo.logDose(c, { medication_id: m.id, scheduled_for: ds[0].scheduled_for, status: 'taken' })).status, 'taken');
  c.clock('2026-12-03 14:05');
  const s = await repo.logDose(c, { medication_id: m2.id, scheduled_for: '2026-12-03T14:00:00+05:30', status: 'snoozed', snooze_minutes: 15 });
  assert.equal(s.status, 'snoozed');
  assert.ok(s.snoozed_until!.startsWith('2026-12-03T14:20'), s.snoozed_until!);
  c.clock('2026-12-03 16:30'); // past snooze + 2 h grace
  assert.deepEqual(Object.fromEntries((await repo.doses(c)).map((d) => [d.time, d.status])),
    { '08:00': 'taken', '14:00': 'missed', '20:00': 'pending' });
  const bad = { medication_id: m.id, status: 'taken' as const };
  assert.equal(await status(repo.logDose(c, { ...bad, scheduled_for: '2026-12-03T09:00:00+05:30' })), 422);
  assert.equal(await status(repo.logDose(c, { ...bad, scheduled_for: '2026-12-04T08:00:00+05:30' })), 422);
  const sum = await repo.summary(c);
  assert.deepEqual([sum.taken_today, sum.total_today], [1, 3]);
  assert.equal(sum.next_dose!.time, '20:00');
  assert.deepEqual(sum.adherence_7d, { taken: 1, due: 2, percent: 50 });
});

test('dose taken at another time', async () => {
  const c = await setup();
  c.clock('2026-12-03 07:00');
  const m = await add(c, 'Telma 40', { times: ['08:00'] });
  c.clock('2026-12-03 10:00');
  const body = { medication_id: m.id, scheduled_for: '2026-12-03T08:00:00+05:30', status: 'taken' as const };
  const r = await repo.logDose(c, { ...body, taken_at: '2026-12-03T08:40:00+05:30' });
  assert.equal(r.status, 'taken');
  assert.ok(r.taken_at!.startsWith('2026-12-03T08:40'));
  assert.ok((await repo.doses(c))[0].taken_at!.startsWith('2026-12-03T08:40'));
  assert.equal(await status(repo.logDose(c, { ...body, taken_at: '2026-12-03T11:00:00+05:30' })), 422);
  assert.equal(await status(repo.logDose(c, { ...body, status: 'skipped', taken_at: '2026-12-03T08:40:00+05:30' })), 422);
  assert.ok((await repo.logDose(c, body)).taken_at!.startsWith('2026-12-03T10:00'));
});

test('expiry, stop and timeline', async () => {
  const c = await setup();
  c.clock('2026-12-01 07:00');
  const m = await add(c, 'Dolo 650', { times: ['08:00'], batch_no: 'DL2411', expiry_date: '2026-12-20' });
  assert.deepEqual(m.expiry, { status: 'expires_soon', days_left: 19 });
  c.clock('2026-12-03 12:00');
  assert.equal((await repo.summary(c)).expiry!.brand_name, 'Dolo 650');
  const t = await repo.timeline(c, 3);
  assert.deepEqual(t.by_day.map((d) => d.missed), [1, 1, 1]);
  assert.equal(t.current[0].adherence.percent, 0);
  assert.deepEqual(new Set(t.events.map((e) => e.kind)), new Set(['added', 'missed']));
  const stopped = await repo.stopMedication(c, m.id);
  assert.equal(stopped.status, 'stopped');
  assert.equal(stopped.end_date, '2026-12-03');
  assert.deepEqual(await repo.medications(c), []);
  assert.equal((await repo.medications(c, 'stopped')).length, 1);
  assert.ok((await repo.timeline(c)).events.some((e) => e.kind === 'stopped'));
});

test('patch schedule sorts and dedupes times', async () => {
  const c = await setup();
  const m = await add(c, 'Pan 40');
  assert.deepEqual((await repo.updateMedication(c, m.id, { times: ['20:00', '08:00', '08:00'] })).times, ['08:00', '20:00']);
});

test('sources lists the datasets in catalogue.db', async () => {
  const rows = await repo.sources(await setup());
  assert.ok(rows.some((r) => r.source === 'MEDBUDDY_SEED' && r.version === 'dev-batch-1'));
  assert.ok(rows.every((r) => r.imported_at && 'licence_note' in r));
});

// ---- test_delete.py ----
test('delete a current medicine removes it everywhere', async () => {
  const c = await setup();
  c.clock('2026-12-03 10:00');
  const m = await add(c, 'Telma 40', { times: ['08:00'] });
  await repo.logDose(c, { medication_id: m.id, scheduled_for: '2026-12-03T08:00:00+05:30', status: 'taken' });
  await repo.deleteMedication(c, m.id);
  assert.ok((await repo.medications(c, 'all')).every((x) => x.id !== m.id));
  assert.deepEqual((await repo.summary(c)).doses, []);
  assert.ok(!(await repo.timeline(c, 7)).events.some((e) => e.medication_id === m.id));
  assert.equal((await c.me.get('SELECT count(*) AS n FROM dose_log'))!.n, 0);
  assert.equal(await status(repo.deleteMedication(c, m.id)), 404);
});

test('delete a finished medicine, then add it again', async () => {
  const c = await setup();
  const m = await add(c, 'Dolo 650');
  await repo.stopMedication(c, m.id);
  await repo.deleteMedication(c, m.id);
  assert.deepEqual(await repo.medications(c, 'stopped'), []);
  assert.equal((await add(c, 'Dolo 650')).product.brand_name, 'Dolo 650');
});

// ---- test_journal.py ----
test('journal entries merge into the timeline', async () => {
  const c = await setup();
  await add(c, 'Mox 500', { times: ['08:00'] });
  await repo.addJournal(c, { kind: 'visit', event_date: '2026-11-13', event_time: '17:30',
    title: 'Dr. S. Mehta · General physician', place: 'Clinic', details: 'Throat infection.' });
  const lab = await repo.addJournal(c, { kind: 'lab', event_date: '2026-11-28', title: 'HbA1c panel', place: ' ', details: 'HbA1c 7.1 %' });
  const ev = (await repo.timeline(c, 112)).events;
  assert.deepEqual(ev.map((e) => e.kind), ['added', 'lab', 'visit']); // newest first
  const [added, labEv, visitEv] = ev;
  assert.equal(added.detail, 'amoxicillin trihydrate 500 mg');
  assert.equal(added.subtitle, null);
  assert.deepEqual([labEv.journal_id, labEv.place, labEv.detail], [lab.id, null, 'HbA1c 7.1 %']);
  assert.deepEqual([visitEv.time, visitEv.place, visitEv.medication_id], ['17:30', 'Clinic', null]);
  await repo.deleteJournal(c, lab.id);
  assert.equal(await status(repo.deleteJournal(c, lab.id)), 404);
  assert.deepEqual((await repo.timeline(c)).events.map((e) => e.kind), ['added', 'visit']);
});

test('journal validation', async () => {
  const c = await setup();
  const ok = { kind: 'pharmacy' as const, event_date: '2026-12-01', title: 'Apollo Pharmacy' };
  assert.equal(await status(repo.addJournal(c, ok)), 'ok');
  assert.equal(await status(repo.addJournal(c, { ...ok, event_date: '2026-12-04' })), 422); // future
  assert.equal(await status(repo.addJournal(c, { ...ok, kind: 'diagnosis' as never })), 422);
  assert.equal(await status(repo.addJournal(c, { ...ok, title: '  ' })), 422);
  assert.equal(await status(repo.addJournal(c, { ...ok, event_time: '25:00' })), 422);
});

test('a finished medicine reads as finished', async () => {
  const c = await setup();
  const m = await add(c, 'Dolo 650');
  await repo.stopMedication(c, m.id);
  assert.ok((await repo.timeline(c)).events.some((e) => e.title === 'Finished Dolo 650'));
});
