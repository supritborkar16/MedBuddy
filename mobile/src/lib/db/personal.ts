import type { Db } from './sql.ts';

/**
 * personal.db: everything the user typed in. Never shipped, never sent anywhere.
 * A medication keeps its own copy of the product (`product`, JSON in the api.ts Product shape) so a new catalogue
 * with different ids never breaks it; `product_key` (brand|form|route|maker) is its identity across catalogues.
 * "Not listed" products live here, and the API shows them with negative ids so they never clash with the catalogue.
 * Migrations run in order; PRAGMA user_version records how many ran. Append, never edit a shipped one.
 */
const MIGRATIONS = [
  `CREATE TABLE unlisted_product (
     id INTEGER PRIMARY KEY, brand_name TEXT NOT NULL, search_name TEXT NOT NULL, dosage_form TEXT NOT NULL,
     route TEXT NOT NULL, composition_text TEXT, created_at TEXT NOT NULL);
   CREATE TABLE medication (
     id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL, product_key TEXT NOT NULL, search_name TEXT NOT NULL,
     product TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'stopped')),
     start_date TEXT NOT NULL, end_date TEXT, batch_no TEXT, expiry_date TEXT, dose_text TEXT,
     times TEXT NOT NULL DEFAULT '[]', doses_left INTEGER, created_at TEXT NOT NULL);
   CREATE TABLE dose_log (
     id INTEGER PRIMARY KEY, medication_id INTEGER NOT NULL REFERENCES medication(id) ON DELETE CASCADE,
     scheduled_for TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('taken', 'skipped', 'snoozed')),
     snoozed_until TEXT, logged_at TEXT NOT NULL, UNIQUE (medication_id, scheduled_for));
   CREATE TABLE journal_event (
     id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('visit', 'lab', 'pharmacy', 'note')),
     event_date TEXT NOT NULL, event_time TEXT, title TEXT NOT NULL, place TEXT, details TEXT, created_at TEXT NOT NULL);`,
];

export async function migrate(db: Db): Promise<void> {
  await db.exec('PRAGMA foreign_keys = ON');
  const { user_version: done } = (await db.get<{ user_version: number }>('PRAGMA user_version'))!;
  for (let i = done; i < MIGRATIONS.length; i++) {
    await db.tx(async () => {
      await db.exec(MIGRATIONS[i]);
      await db.exec(`PRAGMA user_version = ${i + 1}`);
    });
  }
}
