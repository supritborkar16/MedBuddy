// Ported from the old server's tests/test_batches.py (CSV import stays in the Python catalogue builder).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALERT_FOUND, batchKey, checkBatch, NO_ALERT, NOT_CHECKED } from '../src/lib/core/batches.ts';
import * as repo from '../src/lib/db/repo.ts';
import { setup } from './helpers.ts';

test('batch key ignores case, spaces and dashes', () => {
  assert.equal(batchKey('dol23 - 114'), 'DOL23114');
  assert.equal(batchKey('DOL23114'), 'DOL23114');
  assert.notEqual(batchKey('O0'), batchKey('00')); // letters and digits are never "corrected"
});

test('flagged batch found with source', async () => {
  const c = await setup();
  const r = await checkBatch(c.cat, 'dolo 650', 'dol 23-114');
  assert.equal(r.status, ALERT_FOUND);
  assert.equal(r.alerts[0].alert_type, 'NSQ');
  assert.deepEqual(r.alerts[0].source, { source: 'MEDBUDDY_SEED', source_record_id: 'SEED-B001',
    dataset_version: 'dev-batch-1', review_status: 'UNREVIEWED' });
  assert.deepEqual(r.checked_sources, [{ source: 'MEDBUDDY_SEED', version: 'dev-batch-1' }]);
});

test('same batch on another brand is not matched', async () => {
  // Batch numbers are not unique across makers: Crocin with Dolo's flagged batch must not be flagged.
  assert.equal((await checkBatch((await setup()).cat, 'crocin advance', 'DOL23-114')).status, NO_ALERT);
});

test('unflagged and missing batch', async () => {
  const { cat } = await setup();
  assert.equal((await checkBatch(cat, 'dolo 650', 'DL2411')).status, NO_ALERT);
  assert.equal((await checkBatch(cat, 'dolo 650', null)).status, NOT_CHECKED);
  assert.equal((await checkBatch(cat, 'dolo 650', ' - ')).status, NOT_CHECKED);
});

test('medication and summary show the alert', async () => {
  const c = await setup();
  const pid = (await repo.search(c, 'Combiflam'))[0].id;
  assert.equal((await repo.batchCheck(c, pid, 'cfm2301')).status, ALERT_FOUND);
  const m = await repo.addMedication(c, { product_id: pid, batch_no: 'CFM-2301', times: ['09:00'] });
  assert.equal(m.batch_check.status, ALERT_FOUND);
  assert.deepEqual((await repo.summary(c)).batch_alerts.map((b) => b.brand_name), ['Combiflam']);
  await repo.updateMedication(c, m.id, { batch_no: 'CF9999' });
  assert.deepEqual((await repo.summary(c)).batch_alerts, []);
});
