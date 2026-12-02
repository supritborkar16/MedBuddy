# MedBuddy — Project Brief for Claude Code

MedBuddy is a personal medication-management app with medicine-safety checks, built for India.
It grew out of the **Solvathon 2026** hackathon (IIIT Hyderabad CIE + Apollo Research and Innovations + THIT, 30 Jan – 1 Feb 2026).
Problem area: medication safety across India's pluralistic healthcare (Allopathy, Ayurveda, Unani). Detect drug–drug and herb–drug interactions.

Full planning lives in Notion: "Claude's MedBuddy Output" (https://app.notion.com/p/42adc64f61e88171b4e0d3a2a02c9003),
plus "MedBuddy — Implementation & Planning" and "Healthcare Technology — Product Ideas & Opportunity Backlog".

The developer works on **Windows**. Prefer cross-platform commands and scripts (Python, npm scripts) over bash-only ones.

---

## Confirmed scope decisions (do not reintroduce without asking)

- **NO prescription scanner / prescription OCR** in the initial build. Medicines are entered **manually**.
- **NO caregiver alerts.** Dropped entirely.
- Scanning (medicine box OCR, QR codes) is a **later** phase only.

## Scope (in order of importance)

1. **Manual medicine entry** — search box with autocomplete → user picks the exact product → confirms ingredients.
2. **Interaction & safety checks** — drug–drug, herb–drug, duplicate ingredients. Food/alcohol rules later.
3. **Scheduler & reminders** — schedules, taken/skipped/missed logging, snooze. Deterministic, never AI-driven.
4. **Expiry & batch tracking** — recall matching later.
5. **Medication timeline** — current and past medicines, adherence history.
6. **Later:** box OCR (Google ML Kit, on-device, free) and Schedule H2 QR-code parsing.

---

## Non-negotiable safety rules

- Never show "safe". Use exactly three outcomes:
  - `INTERACTION_FOUND`
  - `NO_INTERACTION_FOUND_IN_CHECKED_SOURCES`
  - `UNABLE_TO_ASSESS` (unknown/unverified product, missing data)
- Every warning must come from a **stored, sourced record** (source, source record ID, dataset version). An LLM must never decide that an interaction exists or invent ingredients.
- Never silently guess what a medicine contains. Fuzzy matches are suggestions; the **user confirms**.
- Don't merge different salts, release forms, routes or products just because names look similar.
- Keep severity, evidence strength and clinical relevance as separate fields.
- The app gives decision support only. It never tells users to start/stop/change medicines; it says "consult your doctor or pharmacist".
- Use synthetic data only. No real patient data.
- Check DDInter's licence terms before shipping anything built on it.

---

## Tech stack

- Backend: **Python + FastAPI** (modular monolith).
- Database: **PostgreSQL** with the `pg_trgm` extension for fuzzy search.
- Frontend: **Expo (React Native, SDK 58) + Expo Router**, mobile-first, in `mobile/`. Runs in Expo Go during
  development. (Replaced the earlier Next.js plan so the app can be driven on a real device/emulator by agent-device.)
- Migrations: Alembic. Tests: pytest (backend), agent-device flows (app on a device).
- Docker Compose for local Postgres (port **5433**; a `medbuddy_test` DB is created for pytest).
- **Device testing: [agent-device](https://github.com/callstack/agent-device)** (Callstack, MIT) — CLI + MCP server that
  lets an agent open the app on an Android emulator / iOS simulator, read accessibility snapshots, tap, type, take
  screenshots and replay `.ad` test scripts. Use it to verify every UI change on the device, not just with unit tests.

## Core data model

```
product (id, brand_name, strength_text, dosage_form, route, manufacturer, verification_status)
  └─ product_ingredient (product_id → ingredient_id, amount, unit)
       └─ ingredient (id, canonical_name, salt, base_moiety_id, system: allopathic|ayurvedic|unani)
            ├─ ingredient_alias (ingredient_id, alias, alias_type: spelling|synonym|sanskrit|common)
            ├─ external_id (ingredient_id, system: DDINTER|RXNORM|ATC, code)
            └─ ingredient_class (ingredient_id → drug_class_id)
drug_class (id, name, atc_code)
interaction_rule (id, subject_a_type, subject_a_id, subject_b_type, subject_b_id,   -- ingredient or drug_class
                  severity, mechanism, management, evidence_level, clinical_relevance,
                  source, source_record_id, dataset_version, review_status)
dataset_version (id, source, version, imported_at, licence_note)
-- personal layer (single user for now, no auth)
medication (id, product_id, status active|stopped, start_date, end_date, batch_no, expiry_date,
            dose_text, times[] "HH:MM" Asia/Kolkata, check_outcome)
dose_log (medication_id, scheduled_for, status taken|skipped|snoozed, snoozed_until)   -- "missed" is derived
```
Also: `product.search_name` (normalised brand, trigram-indexed), `product.composition_text` (what the user typed for
"Not listed"), `product_ingredient.part_used` (Ayurvedic; amounts in `part` units are proportions).

Rules:
- Store each pair in a fixed order: `(type, id)` of `a` ≤ `b` (CHECK constraint), so A+B and B+A are the same row. Equal is
  allowed only for class-with-itself rules (two different NSAIDs).
- Check interactions on the **base moiety** (losartan, not losartan potassium). Check duplicates on ingredient + strength.
- Support class-level rules (e.g. NSAIDs + anticoagulants) as well as ingredient-level rules.
- When a medicine is added, check only the new one against existing ones (n-1 pairs), not every pair again.

## Medicine matching flow

1. Normalise text: lowercase, strip words like "tablet", "IP", "mg".
2. Exact match on product name or alias.
3. Otherwise fuzzy search with `pg_trgm`, return the top 5 candidates.
4. User picks one.
5. If none fits → "Not listed" → user types the composition from the pack → product saved as `UNVERIFIED`.
6. Any check involving an unverified product returns `UNABLE_TO_ASSESS` for that product until it's reviewed.
7. "Not listed" entries go into a review queue; verified ones become catalogue products.

Hard cases to test: Pan 40 vs Pan-D (adds domperidone); Combiflam (ibuprofen + paracetamol);
Dolo + Crocin (duplicate paracetamol); salt forms; diclofenac gel vs tablet; typos like "amoxycillin";
Ayurvedic classical formulations (Triphala = amalaki + bibhitaki + haritaki).

## Data sources

- **DDInter** (drug–drug interactions): CSV downloads from https://ddinter.scbdd.com/ → put them in `data/raw/ddinter/`. Inspect the real schema before designing the importer.
- **Ingredients seed:** ~200 most-prescribed molecules; the National List of Essential Medicines and the Jan Aushadhi product list are free starting points.
- **Indian brands:** for prototyping only, Kaggle scraped Indian-medicine datasets (unclear licence, has errors — never treat as verified).
- **Ayurvedic formulations:** Ayurvedic Formulary of India / Ayurvedic Pharmacopoeia of India. Enter manually with herb, part used and proportion. Herb–drug evidence needs expert review and an evidence-level field.
- Raw downloads stay in `data/raw/` and are not committed if their licence forbids redistribution.

---

## Repository layout & commands

```
backend/    FastAPI app (app/), Alembic (alembic/), pytest (tests/)
  app/models.py  matching.py  interactions.py  schedule.py  main.py  seed.py  ddinter.py
mobile/     Expo app. Routes in src/app/ (tabs: Summary, Medicines, Safety, Timeline; add/ flow; medication/[id])
  e2e/flows/*.ad  agent-device test scripts     e2e/run.mjs  runner (resets DB per flow)
design/     concept screens the UI follows      data/raw/ddinter/  DDInter CSVs (not committed)
.mcp.json   registers the agent-device MCP server for Claude Code
```

Run (Windows, from the repo root; each in its own terminal):
```
docker compose up -d
cd backend && python -m venv .venv && .venv\Scripts\pip install -r requirements.txt
.venv\Scripts\alembic upgrade head && .venv\Scripts\python -m app.seed      # add --reset to wipe personal data
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
.venv\Scripts\python -m pytest -q
cd mobile && npm install && npx expo start          # then: npx tsc --noEmit ; npx expo lint
npm run e2e                                          # METRO_PORT=xxxx if Metro isn't on 8081
```

## agent-device (use it throughout)

Installed globally: `npm install -g agent-device@latest` (0.21.x). Read version-matched help instead of guessing:
`agent-device help workflow | react-native | scripting | debugging`. MCP server: `.mcp.json` (`agent-device mcp`).

Loop for any UI change: open → `snapshot -i` → press/fill by `id="testID"` or `label="…"` → `wait` for the expected
text → `screenshot` → close. Every interactive element in the app has a `testID`; add one to anything new.

```
adb reverse tcp:8000 tcp:8000        # app reaches the API at 127.0.0.1:8000 (10.0.2.2 hung on this Windows host)
agent-device open host.exp.exponent "exp://127.0.0.1:8081?__expo_disable_fab=1&__expo_disable_onboarding=1" --platform android --relaunch --session medbuddy
agent-device snapshot -i --session medbuddy
agent-device press 'id="add-medicine"' --session medbuddy
agent-device close --session medbuddy
```

Gotchas learned on this machine:
- Expo Go's package is `host.exp.exponent` (not "Expo Go"). `__expo_disable_fab=1` hides Expo Go's floating gear,
  which otherwise sits on top of header-right buttons.
- Sessions are keyed by working directory unless you pass `--session`; always pass one.
- In `.ad` scripts, replays resolve a target once: put `wait '<selector>' 10000` before each press/fill after navigation.
  First line must be `context platform=android`. Variables: `${APP_URL}` ← env `AD_VAR_APP_URL`.
- If the daemon "made no startup progress", check for orphaned `agent-device\dist\src\internal\daemon.js` node
  processes and a stale `~/.agent-device/daemon.json`; stop them and retry. Start it only after the emulator has booted.
- Emulator "unauthorized" in `adb devices`: cold-boot it (`emulator -avd Medium_Phone_API_37.0 -no-snapshot-load`).
- Expo Go 58 throws a NullPointerException from `setNotificationChannelAsync`; reminders fall back to the default
  channel. A development build (`npx expo run:android`) uses the real module.

## Build order

1. **Data proof of concept (current phase):**
   - Postgres schema + migrations for the model above.
   - DDInter importer (after inspecting the files).
   - Seed ~200 ingredients linked to DDInter IDs (hand-verified) and ~50 common Indian brands.
   - `check_interactions(medicine_list)` → interactions found, duplicate ingredients, and items unable to assess, each with source evidence.
   - Tests for the hard cases above.
   - **Acceptance:** given two verified medicines, resolve ingredients, generate pairs, query the local DB and return a traceable result with no live external lookup.
2. Manual entry API + autocomplete + "Not listed" fallback.
3. Interaction check on every add; minimal mobile UI showing colour-coded results with sources.
4. Schedules and reminders.
5. Ayurvedic layer: 20–30 classical formulations mapped to herbs.
6. Later: box OCR (ML Kit), then QR parsing.

## Working conventions

- Keep confirmed decisions separate from ideas; ask before expanding scope.
- Small, tested steps. Run tests before saying something works.
- Update the "Current status" section below as phases complete.

## Current status (3 Dec 2026)

Phases 1–5 are built in a first version. Phase 6 (OCR/QR) is not started, as decided.
- Backend: schema + migration `0001`, matcher, `check_interactions` (n-1 pairs on add, base moiety, class rules,
  duplicates with per-dose totals, unverified → UNABLE_TO_ASSESS), meds/doses/summary/timeline/review-queue APIs.
  29 pytest tests cover the hard cases (Pan 40 vs Pan-D, Combiflam, Dolo + Crocin, salt forms, diclofenac gel vs
  tablet, amoxycillin, Triphala, herb–drug, pair order, DDInter import).
- Seed (`app/seed.py`): 55 allopathic molecules (+ salt forms), 20 Ayurvedic herbs, 60 Indian brands, 9 classical
  formulations, 37 hand-written rules. **All dev-only**: rules are `MEDBUDDY_SEED`/UNREVIEWED and shown in the app as
  "Not yet clinically reviewed"; brand compositions need pharmacist verification.
- DDInter importer is written and tested against a fixture, but the header it expects is unverified. Real CSVs are
  still not in `data/raw/ddinter/`. Licence still unchecked.
- Mobile: all four tabs + add flow + "Not listed" + medicine detail (schedule, batch, expiry, finish) + daily local
  reminders. tsc and expo lint clean. 3 agent-device flows pass on the Android emulator.
- Not done: ~200 ingredients / 20–30 formulations (needs NLEM / AFI source entry), reviewer UI for the review queue
  (API only), auth/multi-user, iOS run (needs a Mac), dark-mode check on device.
