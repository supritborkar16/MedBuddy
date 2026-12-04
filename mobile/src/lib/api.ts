import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Dev: the API runs on the computer serving the JS bundle, so reuse that host (phone on Wi-Fi: the PC's LAN IP;
// emulator opened at 127.0.0.1 with `adb reverse tcp:8000 tcp:8000`). EXPO_PUBLIC_API_URL overrides.
const bundleHost = Constants.expoConfig?.hostUri?.split(':')[0];
export const API_URL = process.env.EXPO_PUBLIC_API_URL
  ?? `http://${bundleHost ?? (Platform.OS === 'android' ? '127.0.0.1' : 'localhost')}:8000`;
const TIMEOUT_MS = 10000;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response;
  // A firewall drops packets silently; without a timeout the screen spins forever.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    res = await fetch(API_URL + path, {
      method: init?.method ?? 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      signal: abort.signal,
    });
  } catch {
    throw new ApiError(0, `Can't reach the MedBuddy server at ${API_URL}. Check that it is running and that this `
      + 'phone is on the same Wi-Fi as the computer.');
  } finally {
    clearTimeout(timer);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data?.detail;
    throw new ApiError(res.status, typeof d === 'string' ? d : Array.isArray(d) ? d.map((e) => e.msg).join('\n') : `Error ${res.status}`);
  }
  return data as T;
}

export const api = {
  health: () => call<{ ok: boolean }>('/health'),
  search: (q: string) => call<ProductMatch[]>(`/products/search?q=${encodeURIComponent(q)}`),
  product: (id: number) => call<Product>(`/products/${id}`),
  unlisted: (body: { brand_name: string; composition_text: string; dosage_form: string; route: string }) =>
    call<Product>('/products/unlisted', { method: 'POST', body }),
  medications: (status: 'active' | 'stopped' | 'all' = 'active') => call<Medication[]>(`/medications?status=${status}`),
  addMedication: (body: MedicationInput) =>
    call<{ medication: Medication; check: CheckResult }>('/medications', { method: 'POST', body }),
  updateMedication: (id: number, body: Partial<MedicationInput>) =>
    call<Medication>(`/medications/${id}`, { method: 'PATCH', body }),
  stopMedication: (id: number) => call<Medication>(`/medications/${id}/stop`, { method: 'POST' }),
  deleteMedication: (id: number) => call<null>(`/medications/${id}`, { method: 'DELETE' }),
  safety: () => call<CheckResult>('/safety'),
  sources: () => call<{ source: string; version: string; imported_at: string; licence_note: string }[]>('/sources'),
  batchCheck: (productId: number, batchNo: string) =>
    call<BatchCheck>(`/batch-check?product_id=${productId}&batch_no=${encodeURIComponent(batchNo)}`),
  logDose: (body: { medication_id: number; scheduled_for: string; status: 'taken' | 'skipped' | 'snoozed'; snooze_minutes?: number }) =>
    call<Dose>('/doses', { method: 'POST', body }),
  summary: () => call<Summary>('/summary'),
  timeline: (days: number) => call<Timeline>(`/timeline?days=${days}`),
  doses: (day: string) => call<Dose[]>(`/doses?day=${day}`),
  addJournal: (body: JournalInput) => call<JournalInput & { id: number }>('/journal', { method: 'POST', body }),
  deleteJournal: (id: number) => call<null>(`/journal/${id}`, { method: 'DELETE' }),
  addReview: (body: ReviewInput) => call<{ id: number }>('/interaction-reviews', { method: 'POST', body }),
  deleteReview: (id: number) => call<null>(`/interaction-reviews/${id}`, { method: 'DELETE' }),
};

export type ReviewInput = {
  rule_id: number; medication_a_id: number; medication_b_id: number; reviewer_name: string;
  reviewer_role: 'doctor' | 'pharmacist'; reviewed_on: string; plan_text: string;
};
/** The user's own note. `current` false = something changed since, so the finding shows as a normal warning. */
export type InteractionReview = Omit<ReviewInput, 'rule_id' | 'medication_a_id' | 'medication_b_id'> & {
  id: number; current: boolean; stale_reason: string | null;
};

export type Outcome = 'INTERACTION_FOUND' | 'NO_INTERACTION_FOUND_IN_CHECKED_SOURCES' | 'UNABLE_TO_ASSESS';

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
  dose_text: string | null; times: string[]; check_outcome: Outcome | null; batch_check: BatchCheck;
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
};

type Side = { product_id: number; brand_name: string; route: string; ingredient: string; medication_id?: number | null };
export type Interaction = {
  rule_id: number; review?: InteractionReview | null;
  a: Side; b: Side; matched_on: { type: string; name: string }[];
  severity: string; evidence_level: string | null; clinical_relevance: string | null;
  mechanism: string | null; management: string | null;
  source: {
    source: string; source_record_id: string; dataset_version: string; review_status: string;
    citation_text: string | null; citation_url: string | null; pmid: string | null; licence: string | null;
    reviewed_by: string | null; reviewed_on: string | null;
  };
};
export type Duplicate = {
  ingredient_id: number; ingredient: string;
  products: { product_id: number; brand_name: string; route: string; ingredient: string; amount: number | null; unit: string | null }[];
  total_per_dose: { amount: number; unit: string } | null;
};
export type CheckResult = {
  outcome: Outcome; checked_products: { id: number; brand_name: string }[]; new_product_id: number | null;
  pairs_checked: number; interactions: Interaction[]; duplicates: Duplicate[];
  unable_to_assess: { product_id: number; brand_name: string; reason: string }[];
  checked_sources: { source: string; version: string }[]; disclaimer: string;
};

export type DoseStatus = 'pending' | 'taken' | 'skipped' | 'snoozed' | 'missed';
export type Dose = {
  medication_id: number; brand_name: string; dose_text: string | null; ingredients_text: string;
  scheduled_for: string; time: string; status: DoseStatus; snoozed_until: string | null;
};
export type Adherence = { taken: number; due: number; percent: number | null };
export type Summary = {
  date: string; doses: Dose[]; taken_today: number; total_today: number; next_dose: Dose | null;
  safety: { outcome: Outcome; interactions: number; pairs: number; duplicates: number; unable: number; headline: Interaction | null };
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
