/** Medicine matching (ported from the old server's matching.py, deleted in offline Phase 6): normalise -> exact (brand or ingredient alias) -> fuzzy top 5.
 * Results are suggestions only: the user picks the exact product and confirms its ingredients.
 * Fuzzy scores follow pg_trgm's similarity and word_similarity, so ranking matches the old server. */
import type { Product, ProductMatch } from '../api';
import type { Db } from '../db/sql.ts';

const NOISE = new Set(['tablet', 'tablets', 'tab', 'tabs', 'capsule', 'capsules', 'cap', 'caps', 'ip', 'bp', 'usp',
  'mg', 'mcg', 'ml', 'syrup', 'strip', 'churna', 'powder']);

export function normalise(text: string): string {
  const t = text.toLowerCase()
    .replace(/(\d)\s*(mg|mcg|ml)\b/g, '$1') // "650mg" -> "650"
    .replace(/[^a-z0-9.%]+/g, ' '); // "Pan-D" -> "pan d"; never merges it with "pan"
  return t.split(' ').filter((w) => w && !NOISE.has(w)).join(' ');
}

// ---- pg_trgm: words of letters/digits, each padded "  word " and cut into 3-letter pieces ----
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

function trigrams(ws: string[]): Set<string> {
  const out = new Set<string>();
  for (const w of ws) {
    const p = `  ${w} `;
    for (let i = 0; i + 3 <= p.length; i++) out.add(p.slice(i, i + 3));
  }
  return out;
}

const shared = (a: Set<string>, b: Set<string>) => { let n = 0; for (const t of a) if (b.has(t)) n++; return n; };

/** Scores names against `q`: the greater of pg_trgm similarity (whole strings) and word_similarity (how much of
 * `q` appears in the best run of whole words of the name). `q`'s trigrams are built once for many names. */
export function scorer(q: string): (s: string) => number {
  const tq = trigrams(words(q));
  return (s) => {
    const ws = words(s).map((w) => trigrams([w]));
    const all = new Set(ws.flatMap((t) => [...t]));
    const n = shared(tq, all);
    let best = tq.size + all.size - n ? n / (tq.size + all.size - n) : 0;
    if (!tq.size) return best;
    for (let i = 0; i < ws.length; i++) {
      const run = new Set<string>();
      for (let j = i; j < ws.length; j++) {
        for (const t of ws[j]) run.add(t);
        best = Math.max(best, shared(tq, run) / tq.size);
      }
    }
    return best;
  };
}

// ---- ingredients: a few hundred names and aliases, read once per catalogue ----
type IngName = { iid: number; name: string; base: number };
const ingCache = new WeakMap<Db, Promise<IngName[]>>();

function ingredientNames(cat: Db): Promise<IngName[]> {
  if (!ingCache.has(cat)) {
    ingCache.set(cat, cat.all<IngName>(
      `SELECT i.id AS iid, lower(i.canonical_name) AS name, coalesce(i.base_moiety_id, i.id) AS base FROM ingredient i
       UNION ALL SELECT a.ingredient_id, lower(a.alias), coalesce(i.base_moiety_id, i.id)
       FROM ingredient_alias a JOIN ingredient i ON i.id = a.ingredient_id`));
  }
  return ingCache.get(cat)!;
}

/** Base-moiety ids whose name or alias matches, scored (a salt form counts as its base). */
async function ingredientIds(cat: Db, n: string, fuzzy: boolean): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  const score = scorer(n);
  for (const r of await ingredientNames(cat)) {
    const s = fuzzy ? score(r.name) : r.name === n ? 1 : 0;
    if (fuzzy ? s > 0.6 : s) out.set(r.base, Math.max(out.get(r.base) ?? 0, s));
  }
  return out;
}

async function productsWith(cat: Db, base: Map<number, number>): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  if (!base.size) return out;
  const ids = [...base.keys()];
  const marks = ids.map(() => '?').join(',');
  for (const r of await cat.all(
    `SELECT pi.product_id AS pid, coalesce(i.base_moiety_id, i.id) AS base FROM product_ingredient pi
     JOIN ingredient i ON i.id = pi.ingredient_id WHERE i.id IN (${marks}) OR i.base_moiety_id IN (${marks})`,
    [...ids, ...ids])) {
    out.set(r.pid, Math.max(out.get(r.pid) ?? 0, base.get(r.base)!));
  }
  return out;
}

// ---- candidates for the fuzzy step ----
const CANDIDATES = 500;
const ftsPhrase = (s: string) => `"${s.replace(/"/g, '""')}"`;

/** Brand rows worth scoring: the whole term as a substring, else either half of it (one typo spares a half).
 * shortcut: FTS returns matches in id order, so past CANDIDATES rows a better-scoring name can be missed; rank
 * in SQL if real searches show it. */
async function brandCandidates(cat: Db, terms: string[]): Promise<{ id: number; search_name: string }[]> {
  const q = (match: string) => cat.all<{ id: number; search_name: string }>(
    'SELECT p.id, p.search_name FROM product_fts f JOIN product p ON p.id = f.rowid WHERE product_fts MATCH ? LIMIT ?',
    [match, CANDIDATES]);
  const long = terms.filter((t) => t.length >= 3);
  if (!long.length) { // trigrams need 3 letters: a 2-letter query is a name prefix
    return cat.all('SELECT id, search_name FROM product WHERE search_name >= ? AND search_name < ? LIMIT ?',
      [terms[0], terms[0] + '￿', CANDIDATES]);
  }
  const rows = await q(long.map(ftsPhrase).join(' OR '));
  if (rows.length >= 20) return rows;
  const halves = long.flatMap((t) => [t.slice(0, Math.ceil(t.length / 2)), t.slice(Math.floor(t.length / 2))])
    .filter((h) => h.length >= 3);
  return halves.length ? q(halves.map(ftsPhrase).join(' OR ')) : rows;
}

// ---- products out, in the api.ts shape ----
export async function catalogueProducts(cat: Db, ids: number[]): Promise<Map<number, Product>> {
  const out = new Map<number, Product>();
  if (!ids.length) return out;
  const marks = ids.map(() => '?').join(',');
  for (const p of await cat.all(`SELECT * FROM product WHERE id IN (${marks})`, ids)) {
    out.set(p.id, {
      id: p.id, brand_name: p.brand_name, strength_text: p.strength_text, dosage_form: p.dosage_form, route: p.route,
      manufacturer: p.manufacturer, verification_status: p.verification_status, composition_text: p.composition_text,
      source: p.source ? 'catalogue' : null, ingredients: [], // never name the outside list
    });
  }
  for (const r of await cat.all(
    `SELECT pi.product_id, pi.ingredient_id, i.canonical_name AS name, i.system, pi.amount, pi.unit, pi.part_used
     FROM product_ingredient pi JOIN ingredient i ON i.id = pi.ingredient_id
     WHERE pi.product_id IN (${marks}) ORDER BY pi.ingredient_id`, ids)) {
    out.get(r.product_id)!.ingredients.push({ ingredient_id: r.ingredient_id, name: r.name, system: r.system,
      amount: r.amount === null ? null : Number(r.amount), unit: r.unit, part_used: r.part_used });
  }
  return out;
}

/** A "Not listed" product typed in by the user (personal.db), shown with a negative id. */
export const unlistedOut = (u: Record<string, any>): Product => ({
  id: -u.id, brand_name: u.brand_name, strength_text: null, dosage_form: u.dosage_form, route: u.route,
  manufacturer: null, verification_status: 'UNVERIFIED', composition_text: u.composition_text, source: null,
  ingredients: [],
});

export async function products(cat: Db, me: Db, ids: number[]): Promise<Map<number, Product>> {
  const out = await catalogueProducts(cat, ids.filter((i) => i > 0));
  const mine = ids.filter((i) => i < 0).map((i) => -i);
  if (mine.length) {
    for (const u of await me.all(`SELECT * FROM unlisted_product WHERE id IN (${mine.map(() => '?').join(',')})`, mine)) {
      out.set(-u.id, unlistedOut(u));
    }
  }
  return out;
}

export async function search(cat: Db, me: Db, query: string, limit = 5): Promise<ProductMatch[]> {
  const n = normalise(query);
  if (n.length < 2) return [];
  // 1-2. Exact: brand name, or a product containing an ingredient called exactly this.
  // "AKT2" on a strip is stored as "akt 2": try the letter/digit-split spelling as an exact name too.
  const spaced = n.replace(/([a-z])(\d)/g, '$1 $2');
  const terms = [...new Set([n, spaced])];
  const named = async (rows: { id: number; search_name: string }[], mine: { id: number; search_name: string }[]) =>
    [...rows, ...mine.map((u) => ({ ...u, id: -u.id }))];
  const marks = terms.map(() => '?').join(',');
  let scores = new Map<number, number>();
  for (const r of await named(
    await cat.all(`SELECT id, search_name FROM product WHERE search_name IN (${marks}) ORDER BY id`, terms),
    await me.all(`SELECT id, search_name FROM unlisted_product WHERE search_name IN (${marks}) ORDER BY id`, terms))) {
    scores.set(r.id, 1);
  }
  for (const pid of (await productsWith(cat, await ingredientIds(cat, n, false))).keys()) {
    if (!scores.has(pid)) scores.set(pid, 0.99);
  }
  let matchType: ProductMatch['match_type'] = 'exact';
  if (!scores.size) {
    // 3. Fuzzy: brand trigram/prefix similarity, plus products containing fuzzily-matched ingredients.
    matchType = 'fuzzy';
    const brands: [number, number][] = [];
    const scores2 = terms.map(scorer);
    const like = terms.map(() => "search_name LIKE ? ESCAPE '\\'").join(' OR ');
    const pattern = (t: string) => `%${t.replace(/[\\%_]/g, '\\$&')}%`;
    for (const r of await named(await brandCandidates(cat, terms),
      await me.all(`SELECT id, search_name FROM unlisted_product WHERE ${like}`, terms.map(pattern)))) {
      const sims = scores2.map((score) => score(r.search_name));
      const prefix = terms.some((t) => r.search_name.startsWith(t));
      if (Math.max(...sims) > 0.3 || prefix) brands.push([r.id, Math.max(...sims) + (prefix ? 0.3 : 0)]);
    }
    brands.sort((a, b) => b[1] - a[1] || a[0] - b[0]); // ties: seed rows first (lowest ids)
    scores = new Map(brands.slice(0, limit * 4));
    for (const [pid, s] of await productsWith(cat, await ingredientIds(cat, n, true))) {
      scores.set(pid, Math.max(scores.get(pid) ?? 0, s * 0.9));
    }
  }
  const ranked = [...scores].sort((a, b) => b[1] - a[1]).slice(0, limit);
  const found = await products(cat, me, ranked.map(([pid]) => pid));
  return ranked.map(([pid, s]) => ({ ...found.get(pid)!, match_type: matchType, score: Math.round(s * 1000) / 1000 }));
}
