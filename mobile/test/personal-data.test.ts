// Ported from the old server's tests/test_personal_data.py: pack count, export, restore, delete everything.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as repo from '../src/lib/db/repo.ts';
import { setup, status, type TestCtx } from './helpers.ts';

const add = async (c: TestCtx, q: string, kw: Record<string, unknown> = {}) =>
  repo.addMedication(c, { product_id: (await repo.search(c, q))[0].id, ...kw });
const take = (c: TestCtx, mid: number, s: 'taken' | 'skipped' = 'taken') =>
  repo.logDose(c, { medication_id: mid, scheduled_for: '2026-12-03T08:00:00+05:30', status: s });
const left = async (c: TestCtx, mid: number) => (await repo.medications(c, 'all')).find((m) => m.id === mid)!.doses_left;

test('taking a dose counts the pack down and undoing counts back', async () => {
  const c = await setup();
  c.clock('2026-12-03 10:00');
  const m = await add(c, 'Telma 40', { times: ['08:00'], doses_left: 3 });
  await take(c, m.id);
  assert.equal(await left(c, m.id), 2);
  await take(c, m.id); // the same dose taken again does not count twice
  assert.equal(await left(c, m.id), 2);
  await take(c, m.id, 'skipped');
  assert.equal(await left(c, m.id), 3);
});

test('pack never goes below zero and unknown stays unknown', async () => {
  const c = await setup();
  c.clock('2026-12-03 10:00');
  const m = await add(c, 'Telma 40', { times: ['08:00'], doses_left: 0 });
  await take(c, m.id);
  assert.equal(await left(c, m.id), 0);
  const n = await add(c, 'Dolo 650', { times: ['08:00'] });
  await take(c, n.id);
  assert.equal(await left(c, n.id), null);
  assert.equal((await repo.updateMedication(c, n.id, { doses_left: 30 })).doses_left, 30);
});

test('export then restore brings everything back', async () => {
  const c = await setup();
  c.clock('2026-12-03 10:00');
  const m = await add(c, 'Telma 40', { times: ['08:00'], batch_no: 'TL1', doses_left: 10 });
  await take(c, m.id);
  const typed = await repo.unlisted(c, { brand_name: 'Grandma Kadha', composition_text: 'tulsi, ginger', dosage_form: 'syrup', route: 'oral' });
  await repo.addMedication(c, { product_id: typed.id, times: ['21:00'] });
  await repo.addJournal(c, { kind: 'visit', event_date: '2026-12-02', title: 'Dr Rao' });

  const dump = JSON.parse(JSON.stringify(await repo.exportAll(c)));
  assert.equal(dump.format, 'medbuddy-export');
  assert.equal(dump.medications.length, 2);
  assert.equal(dump.journal.length, 1);

  await repo.deleteAll(c);
  assert.deepEqual(await repo.medications(c, 'all'), []);
  assert.equal(await status(repo.product(c, typed.id)), 404); // "Not listed" entries are personal data too

  assert.deepEqual(await repo.restore(c, dump), { medications: 2, journal: 1, skipped: [] });
  const meds = Object.fromEntries((await repo.medications(c)).map((x) => [x.product.brand_name, x]));
  assert.equal(meds['Telma 40'].batch_no, 'TL1');
  assert.equal(meds['Telma 40'].doses_left, 9);
  assert.equal(meds['Grandma Kadha'].product.verification_status, 'UNVERIFIED');
  const taken = (await repo.doses(c, '2026-12-03')).filter((d) => d.brand_name === 'Telma 40');
  assert.equal(taken[0].status, 'taken');
});

test('restore replaces what is there and refuses other files', async () => {
  const c = await setup();
  c.clock('2026-12-03 10:00');
  await add(c, 'Telma 40', { times: ['08:00'] });
  const dump = await repo.exportAll(c);
  await add(c, 'Dolo 650');
  assert.equal((await repo.restore(c, dump)).medications, 1);
  assert.deepEqual((await repo.medications(c)).map((m) => m.product.brand_name), ['Telma 40']);
  assert.equal(await status(repo.restore(c, { format: 'something-else' })), 422);
});

test('restore skips a catalogue medicine it cannot find', async () => {
  const c = await setup();
  c.clock('2026-12-03 10:00');
  await add(c, 'Telma 40', { times: ['08:00'] });
  const dump = JSON.parse(JSON.stringify(await repo.exportAll(c)));
  Object.assign(dump.medications[0].product, { id: 999999999, brand_name: 'Nowhere 10' });
  assert.deepEqual(await repo.restore(c, dump), { medications: 0, journal: 0, skipped: ['Nowhere 10'] });
});

test('an old server backup restores by brand, form and route when its ids differ', async () => {
  // Backups made on the server carry Postgres ids; the catalogue on the phone numbers products its own way.
  const c = await setup();
  const old = { format: 'medbuddy-export', version: 1, medications: [{
    product: { id: 424242, brand_name: 'Telma 40', dosage_form: 'tablet', route: 'oral', composition_text: null, user_added: false },
    status: 'active', start_date: '2026-11-30', times: ['08:00'],
    doses: [{ scheduled_for: '2026-12-01T08:00:00+05:30', status: 'taken', snoozed_until: null, logged_at: '2026-12-01T08:05:00.123456+05:30' }],
  }], journal: [] };
  assert.deepEqual(await repo.restore(c, old), { medications: 1, journal: 0, skipped: [] });
  const [d] = await repo.doses(c, '2026-12-01');
  assert.deepEqual([d.brand_name, d.status], ['Telma 40', 'taken']);
});

test('a failed restore leaves the current data untouched', async () => {
  const c = await setup();
  await add(c, 'Telma 40');
  const bad = { format: 'medbuddy-export', medications: [{ product: { id: 1, brand_name: 'x', dosage_form: 'tablet', route: 'oral' },
    status: 'paused', start_date: '2026-12-01' }], journal: [] };
  assert.equal(await status(repo.restore(c, bad)), 422);
  assert.deepEqual((await repo.medications(c)).map((m) => m.product.brand_name), ['Telma 40']);
});
