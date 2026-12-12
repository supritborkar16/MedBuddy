// Ported from the old server's tests/test_matching.py: same queries, same expected results.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalise } from '../src/lib/core/matching.ts';
import * as repo from '../src/lib/db/repo.ts';
import { setup } from './helpers.ts';

const names = (rows: { brand_name: string }[]) => rows.map((r) => r.brand_name);

test('normalise', () => {
  assert.equal(normalise('Dolo 650mg Tablet IP'), 'dolo 650');
  assert.equal(normalise('Pan-D'), 'pan d');
  assert.equal(normalise('Pan 40'), 'pan 40');
});

test('Pan 40 and Pan-D stay separate', async () => {
  const c = await setup();
  assert.deepEqual(names(await repo.search(c, 'Pan 40 tablet')), ['Pan 40']);
  const panD = await repo.search(c, 'Pan-D');
  assert.deepEqual(names(panD), ['Pan-D']);
  assert.deepEqual(new Set(panD[0].ingredients.map((i) => i.name)), new Set(['pantoprazole sodium', 'domperidone']));
  const pan = names(await repo.search(c, 'pan'));
  assert.ok(pan.includes('Pan 40') && pan.includes('Pan-D'), pan.join());
});

test('ingredient spelling alias and typo', async () => {
  const c = await setup();
  const exact = await repo.search(c, 'amoxycillin');
  assert.equal(exact[0].match_type, 'exact');
  assert.deepEqual(new Set(names(exact)), new Set(['Mox 500', 'Augmentin 625 Duo']));
  const fuzzy = await repo.search(c, 'amoxycilin');
  assert.equal(fuzzy[0].match_type, 'fuzzy');
  assert.ok(names(fuzzy).includes('Mox 500'));
  assert.equal(names(await repo.search(c, 'combiflm'))[0], 'Combiflam');
});

test('fuzzy returns at most five', async () => {
  assert.ok((await repo.search(await setup(), 'paracet')).length <= 5);
});

test('diclofenac gel and tablet are different products', async () => {
  const rows = Object.fromEntries((await repo.search(await setup(), 'voveran')).map((r) => [r.brand_name, r]));
  assert.equal(rows['Voveran Emulgel'].route, 'topical');
  assert.equal(rows['Voveran 50'].route, 'oral');
  assert.equal(rows['Voveran Emulgel'].ingredients[0].name, 'diclofenac diethylamine');
  assert.equal(rows['Voveran 50'].ingredients[0].name, 'diclofenac sodium');
});

test('ayurvedic by sanskrit and common name', async () => {
  const c = await setup();
  const triphala = (await repo.search(c, 'Triphala'))[0];
  assert.deepEqual(new Set(triphala.ingredients.map((i) => `${i.name}|${i.amount}|${i.unit}`)),
    new Set(['amalaki|1|part', 'bibhitaki|1|part', 'haritaki|1|part']));
  assert.deepEqual(names(await repo.search(c, 'giloy')), ['Guduchi Churna']);
});

test('short or empty query', async () => {
  const c = await setup();
  assert.deepEqual(await repo.search(c, ''), []);
  assert.deepEqual(await repo.search(c, 'a'), []);
});

async function addCatalogueRow(c: Awaited<ReturnType<typeof setup>>, brand: string, sn: string, form: string) {
  await c.cat.run(`INSERT INTO product (brand_name, search_name, dosage_form, route, verification_status, source, user_added)
    VALUES (?, ?, ?, 'oral', 'UNVERIFIED', 'X', 0)`, [brand, sn, form]);
  await c.cat.exec("INSERT INTO product_fts(product_fts) VALUES ('rebuild')");
}

test('name typed without space finds the exact product', async () => {
  // "AKT2" on the strip is "Akt 2 Tablet" in the catalogue; it must not rank AKT-4 Kit above it.
  const c = await setup(true);
  await addCatalogueRow(c, 'Akt 2 Tablet', 'akt 2', 'tablet');
  for (const q of ['AKT2', 'akt2 tablet', 'akt 2']) {
    const r = await repo.search(c, q);
    assert.deepEqual(names(r), ['Akt 2 Tablet'], q);
    assert.equal(r[0].match_type, 'exact', q);
  }
});

test('name typed without space ranks first in fuzzy', async () => {
  // "AKT3" is stored as "akt 3 kit" (no exact hit), so the fuzzy step must also try "akt 3", not rank AKT-4 Kit first.
  const c = await setup(true);
  await addCatalogueRow(c, 'AKT-4 Kit', 'akt 4 kit', 'kit');
  await addCatalogueRow(c, 'Akt 3 Kit', 'akt 3 kit', 'kit');
  for (const q of ['AKT3', 'akt3 kit', 'akt 3']) assert.equal(names(await repo.search(c, q))[0], 'Akt 3 Kit', q);
});

test('a Not listed product is found by its name', async () => {
  const c = await setup();
  const p = await repo.unlisted(c, { brand_name: 'Grandma Kadha', composition_text: 'tulsi, ginger' });
  assert.ok(p.id < 0);
  assert.deepEqual(names(await repo.search(c, 'grandma kadha')), ['Grandma Kadha']);
  assert.deepEqual(names(await repo.search(c, 'grandma')), ['Grandma Kadha']);
});
