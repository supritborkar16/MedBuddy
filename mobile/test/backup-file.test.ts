import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { isLocked, lock, unlock } from '../src/lib/core/backupFile.ts';

const rnd = (n: number) => new Uint8Array(randomBytes(n));
const backup = { format: 'medbuddy-export', version: 1, medications: [{ product: { brand_name: 'Ecosprin 75' } }], journal: [] };

test('a locked backup opens with its password and hides the contents', async () => {
  const file = await lock(JSON.stringify(backup), 'correct horse', rnd);
  assert.ok(isLocked(file));
  assert.ok(!JSON.stringify(file).includes('Ecosprin'));
  assert.deepEqual(await unlock(file, 'correct horse'), backup);
});

test('wrong password, tampering and short passwords are refused', async () => {
  const file = await lock(JSON.stringify(backup), 'correct horse', rnd);
  await assert.rejects(unlock(file, 'wrong horse'), /Wrong password/);
  const flipped = file.data.slice(0, -2) + (file.data.endsWith('00') ? '01' : '00');
  await assert.rejects(unlock({ ...file, data: flipped }, 'correct horse'), /damaged/);
  await assert.rejects(lock('{}', 'short', rnd), /at least 8/);
  assert.ok(!isLocked(backup)); // an old plain backup still goes straight to restore()
});
