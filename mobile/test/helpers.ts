/// <reference types="node" />
// Test harness: the server's fixed India time, a seed-only catalogue.db, a fresh personal.db per test.
process.env.TZ = 'Asia/Kolkata';

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from '../src/lib/db/personal.ts';
import type { Ctx } from '../src/lib/db/repo.ts';
import type { Db, Param } from '../src/lib/db/sql.ts';

const ROOT = resolve(import.meta.dirname, '..', '..');
const CATALOGUE = join(tmpdir(), 'medbuddy-test-catalogue.db');
const BUILDER = join(ROOT, 'tools', 'build-catalogue', 'build.py');

const bind = (p: Param[] = []) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v));

export function nodeDb(path: string, readOnly = false): Db {
  const d = new DatabaseSync(path, { readOnly });
  let depth = 0;
  return {
    all: async (sql, p) => d.prepare(sql).all(...bind(p)).map((r: object) => ({ ...r })) as any[], // plain objects, as expo-sqlite
    get: async (sql, p) => { const r = d.prepare(sql).get(...bind(p)); return (r ? { ...r } : undefined) as any; },
    run: async (sql, p) => {
      const r = d.prepare(sql).run(...bind(p));
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    exec: async (sql) => { d.exec(sql); },
    tx: async (fn) => {
      const sp = `sp${depth++}`;
      d.exec(`SAVEPOINT ${sp}`);
      try {
        const out = await fn();
        d.exec(`RELEASE ${sp}`);
        return out;
      } catch (e) {
        d.exec(`ROLLBACK TO ${sp}; RELEASE ${sp}`);
        throw e;
      } finally {
        depth--;
      }
    },
  };
}

/** The seed catalogue with SYNTHETIC batch alerts, rebuilt when the seed or the builder changes. */
function catalogue(): string {
  const inputs = [BUILDER, join(ROOT, 'backend', 'app', 'seed.py'), join(ROOT, 'backend', 'app', 'models.py')];
  if (!existsSync(CATALOGUE) || inputs.some((f) => statSync(f).mtimeMs > statSync(CATALOGUE).mtimeMs)) {
    const py = join(ROOT, 'backend', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
    execFileSync(existsSync(py) ? py : 'python', [BUILDER, '--seed-only', '--synthetic', '--out', CATALOGUE]);
  }
  return CATALOGUE;
}

export type TestCtx = Ctx & { clock: (s: string) => void };

/** A fresh personal.db over the seed catalogue; the clock starts at 2026-12-03 09:00 (India time).
 * `writable` gives the test its own catalogue copy, for adding products the way the old tests did. */
export async function setup(writable = false): Promise<TestCtx> {
  const me = nodeDb(':memory:');
  await migrate(me);
  let path = catalogue();
  if (writable) copyFileSync(path, (path = join(mkdtempSync(join(tmpdir(), 'mb-')), 'catalogue.db')));
  let t = new Date('2026-12-03T09:00');
  return { cat: nodeDb(path, !writable), me, now: () => t, clock: (s) => { t = new Date(s.replace(' ', 'T')); } };
}

/** Status of a rejected promise (DataError), or 'ok'. */
export async function status(p: Promise<unknown>): Promise<number | 'ok'> {
  try { await p; return 'ok'; } catch (e) { return (e as { status?: number }).status ?? 500; }
}
