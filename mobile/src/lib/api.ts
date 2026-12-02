import { Platform } from 'react-native';

// Android: 127.0.0.1 via `adb reverse tcp:8000 tcp:8000` (10.0.2.2 hung on this Windows host). Phone on Wi-Fi: set EXPO_PUBLIC_API_URL.
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'android' ? 'http://127.0.0.1:8000' : 'http://localhost:8000');

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method: init?.method ?? 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, `Can't reach MedBuddy server at ${API_URL}`);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data?.detail;
    throw new ApiError(res.status, typeof d === 'string' ? d : Array.isArray(d) ? d.map((e) => e.msg).join('\n') : `Error ${res.status}`);
  }
  return data as T;
}

export const api = {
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
  safety: () => call<CheckResult>('/safety'),
  logDose: (body: { medication_id: number; scheduled_for: string; status: 'taken' | 'skipped' | 'snoozed'; snooze_minutes?: number }) =>
    call<Dose>('/doses', { method: 'POST', body }),
  summary: () => call<Summary>('/summary'),
  timeline: (days: number) => call<Timeline>(`/timeline?days=${days}`),
};

export type Outcome = 'INTERACTION_FOUND' | 'NO_INTERACTION_FOUND_IN_CHECKED_SOURCES' | 'UNABLE_TO_ASSESS';

export type ProductIngredient = {
  ingredient_id: number; name: string; system: string; amount: number | null; unit: string | null; part_used: string | null;
};
export type Product = {
  id: number; brand_name: string; strength_text: string | null; dosage_form: string; route: string;
  manufacturer: string | null; verification_status: 'VERIFIED' | 'UNVERIFIED'; composition_text: string | null;
  ingredients: ProductIngredient[];
};
export type ProductMatch = Product & { match_type: 'exact' | 'fuzzy'; score: number };

export type Medication = {
  id: number; product: Product; status: 'active' | 'stopped'; start_date: string; end_date: string | null;
  batch_no: string | null; expiry_date: string | null;
  expiry: { status: 'expired' | 'expires_soon' | 'ok' | 'unknown'; days_left: number | null };
  dose_text: string | null; times: string[]; check_outcome: Outcome | null;
};
export type MedicationInput = {
  product_id: number; dose_text?: string | null; times?: string[]; batch_no?: string | null; expiry_date?: string | null;
};

type Side = { product_id: number; brand_name: string; route: string; ingredient: string };
export type Interaction = {
  a: Side; b: Side; matched_on: { type: string; name: string }[];
  severity: string; evidence_level: string | null; clinical_relevance: string | null;
  mechanism: string | null; management: string | null;
  source: { source: string; source_record_id: string; dataset_version: string; review_status: string };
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
  safety: { outcome: Outcome; interactions: number; duplicates: number; unable: number; headline: Interaction | null };
  expiry: (Medication['expiry'] & { medication_id: number; brand_name: string; batch_no: string | null; expiry_date: string }) | null;
  adherence_7d: Adherence; medication_count: number;
};
export type Timeline = {
  start: string; end: string; by_day: { date: string; scheduled: number; taken: number; missed: number }[];
  overall: Adherence; current: (Medication & { adherence: Adherence })[];
  events: { date: string; kind: 'added' | 'stopped' | 'missed'; title: string; subtitle: string | null; medication_id: number }[];
};
