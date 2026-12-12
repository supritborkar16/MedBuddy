import AsyncStorage from '@react-native-async-storage/async-storage';
import { bytesToHex } from '@noble/ciphers/utils.js';
import { Asset } from 'expo-asset';
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';

import { migrate } from './db/personal';
import * as repo from './db/repo';
import { expoDb } from './db/sql';

/** Every call runs on the phone: catalogue.db (read-only, shipped in the app) + personal.db (what the user typed).
 * Nothing here touches the network. Errors are DataError with the old HTTP status (404, 409, 422). */
const CATALOGUE = require('../../assets/catalogue.db');
const CATALOGUE_KEY = 'catalogue-hash';
const DB_KEY = 'medbuddy.personalDbKey';

/** personal.db is encrypted with SQLCipher; its random key lives in the Android Keystore (expo-secure-store), never
 * in a file or a backup. Expo Go's plain SQLite ignores the PRAGMA, so there the file stays unencrypted. */
async function personalKey(): Promise<string> {
  let k = await SecureStore.getItemAsync(DB_KEY);
  if (!k) {
    k = bytesToHex(getRandomBytes(32));
    await SecureStore.setItemAsync(DB_KEY, k);
  }
  return k;
}

async function open(): Promise<repo.Ctx> {
  // Copy the bundled catalogue out once, and again only when the app ships a different one.
  const hash = Asset.fromModule(CATALOGUE).hash ?? '';
  const seen = await AsyncStorage.getItem(CATALOGUE_KEY);
  await SQLite.importDatabaseFromAssetAsync('catalogue.db', { assetId: CATALOGUE, forceOverwrite: seen !== hash });
  if (seen !== hash) await AsyncStorage.setItem(CATALOGUE_KEY, hash);
  const cat = expoDb(await SQLite.openDatabaseAsync('catalogue.db'));
  const raw = await SQLite.openDatabaseAsync('personal.db');
  await raw.execAsync(`PRAGMA key = "x'${await personalKey()}'"`); // must be the first statement on the connection
  const me = expoDb(raw);
  await migrate(me);
  return { cat, me, now: () => new Date() };
}

let ctx: Promise<repo.Ctx> | null = null;
const db = () => (ctx ??= open().catch((e) => { ctx = null; throw e; }));
const local = <A extends unknown[], R>(f: (c: repo.Ctx, ...a: A) => Promise<R>) => async (...a: A) => f(await db(), ...a);

export const api = {
  /** Developer screen: both databases answer; cipher is SQLCipher's version ('' on plain SQLite: personal.db unencrypted). */
  health: local(async (c) => ({
    ok: !!(await c.cat.get('SELECT 1 AS ok')) && !!(await c.me.get('SELECT count(*) AS n FROM medication')),
    cipher: ((await c.me.get<{ cipher_version: string }>('PRAGMA cipher_version'))?.cipher_version ?? ''),
  })),
  search: local(repo.search),
  product: local(repo.product),
  unlisted: local(repo.unlisted),
  medications: local(repo.medications),
  addMedication: local(repo.addMedication),
  updateMedication: local(repo.updateMedication),
  stopMedication: local(repo.stopMedication),
  deleteMedication: local(repo.deleteMedication),
  sources: local(repo.sources),
  batchCheck: local(repo.batchCheck),
  logDose: local(repo.logDose),
  summary: local(repo.summary),
  timeline: local(repo.timeline),
  doses: local(repo.doses),
  addJournal: local(repo.addJournal),
  deleteJournal: local(repo.deleteJournal),
  /** Settings → Your data. The export is also the backup file that restore reads back. */
  exportAll: local(repo.exportAll),
  restore: local(repo.restore),
  deleteAll: local(repo.deleteAll),
};

export type ProductIngredient = {
  ingredient_id: number; name: string; system: string; amount: number | null; unit: string | null; part_used: string | null;
};
export type Product = {
  id: number; brand_name: string; strength_text: string | null; dosage_form: string; route: string;
  manufacturer: string | null; verification_status: 'VERIFIED' | 'UNVERIFIED'; composition_text: string | null;
  source: string | null; // null: seed or typed by the user; else a bulk online catalogue (unverified)
  ingredients: ProductIngredient[];
};
export type ProductMatch = Product & { match_type: 'exact' | 'fuzzy'; score: number };

export type Medication = {
  id: number; product: Product; status: 'active' | 'stopped'; start_date: string; end_date: string | null;
  batch_no: string | null; expiry_date: string | null;
  expiry: { status: 'expired' | 'expires_soon' | 'ok' | 'unknown'; days_left: number | null };
  dose_text: string | null; times: string[]; batch_check: BatchCheck;
  /** Doses left in the pack; null when not tracked. Counts down as doses are marked taken. */
  doses_left: number | null;
};
/** Batch alerts: exact brand + batch match against stored regulator alerts. Never "safe". */
export type BatchStatus = 'ALERT_FOUND' | 'NO_ALERT_FOUND_IN_CHECKED_SOURCES' | 'NOT_CHECKED';
export type BatchAlert = {
  brand_name: string; batch_no: string; manufacturer: string | null; alert_type: 'NSQ' | 'SPURIOUS' | 'RECALL';
  reason: string; issued_on: string | null;
  source: { source: string; source_record_id: string; dataset_version: string; review_status: string };
};
export type BatchCheck = { status: BatchStatus; alerts: BatchAlert[]; checked_sources: { source: string; version: string }[] };
export type MedicationInput = {
  product_id: number; dose_text?: string | null; times?: string[]; batch_no?: string | null; expiry_date?: string | null;
  doses_left?: number | null;
};

export type DoseStatus = 'pending' | 'taken' | 'skipped' | 'snoozed' | 'missed';
export type Dose = {
  medication_id: number; brand_name: string; dosage_form: string; dose_text: string | null; ingredients_text: string;
  scheduled_for: string; time: string; status: DoseStatus; snoozed_until: string | null; taken_at: string | null;
};
export type Adherence = { taken: number; due: number; percent: number | null };
export type Summary = {
  date: string; doses: Dose[]; taken_today: number; total_today: number; next_dose: Dose | null;
  expiry: (Medication['expiry'] & { medication_id: number; brand_name: string; batch_no: string | null; expiry_date: string }) | null;
  adherence_7d: Adherence; medication_count: number;
  batch_alerts: { medication_id: number; brand_name: string; batch_no: string; alerts: BatchAlert[] }[];
};
export type Timeline = {
  start: string; end: string; by_day: { date: string; scheduled: number; taken: number; missed: number }[];
  overall: Adherence; current: (Medication & { adherence: Adherence })[];
  events: TimelineEvent[];
};

export type JournalKind = 'visit' | 'lab' | 'pharmacy' | 'note';
export type JournalInput = {
  kind: JournalKind; event_date: string; event_time?: string | null; title: string; place?: string | null; details?: string | null;
};
export type TimelineEvent = {
  date: string; kind: 'added' | 'stopped' | 'missed' | JournalKind; title: string;
  subtitle: string | null; detail: string | null; time: string | null; place: string | null;
  medication_id: number | null; journal_id: number | null;
};
