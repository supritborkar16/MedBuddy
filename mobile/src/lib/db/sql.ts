import type { SQLiteDatabase } from 'expo-sqlite';

export type Row = Record<string, any>;
export type Param = string | number | null | undefined | boolean;

/** The few calls the data layer needs. The app wraps expo-sqlite; tests wrap node:sqlite (test/nodeDb.ts). */
export interface Db {
  all<T = Row>(sql: string, params?: Param[]): Promise<T[]>;
  get<T = Row>(sql: string, params?: Param[]): Promise<T | undefined>;
  run(sql: string, params?: Param[]): Promise<{ lastInsertRowId: number; changes: number }>;
  exec(sql: string): Promise<void>;
  /** All or nothing: a throw inside rolls every write back. */
  tx<T>(fn: () => Promise<T>): Promise<T>;
}

/** A failed request, with the HTTP status the old API used (404 not found, 409 conflict, 422 invalid). */
export class DataError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const bind = (params: Param[] = []) => params.map((p) => (p === undefined ? null : typeof p === 'boolean' ? Number(p) : p));

export function expoDb(db: SQLiteDatabase): Db {
  return {
    all: (sql, params) => db.getAllAsync(sql, bind(params)),
    get: async (sql, params) => (await db.getFirstAsync(sql, bind(params))) ?? undefined,
    run: (sql, params) => db.runAsync(sql, bind(params)),
    exec: (sql) => db.execAsync(sql),
    tx: async (fn) => {
      let out!: Awaited<ReturnType<typeof fn>>;
      await db.withTransactionAsync(async () => { out = await fn(); });
      return out;
    },
  };
}
