# MedBuddy — Project Brief for Claude Code

MedBuddy is a personal medication tracker built for India: medicines, reminders, a timeline, and batch/expiry tracking.
It grew out of the **Solvathon 2026** hackathon (IIIT Hyderabad CIE + Apollo Research and Innovations + THIT, 30 Jan – 1 Feb 2026).
Problem area: medication safety across India's pluralistic healthcare (Allopathy, Ayurveda, Unani).

Full planning lives in Notion: "Claude's MedBuddy Output" (https://app.notion.com/p/42adc64f61e88171b4e0d3a2a02c9003),
plus "MedBuddy — Implementation & Planning" and "Healthcare Technology — Product Ideas & Opportunity Backlog".

The developer works on **Windows**. Prefer cross-platform commands and scripts (Python, npm scripts) over bash-only ones.

---

## Confirmed scope decisions (do not reintroduce without asking)

- **NO prescription scanner / prescription OCR** in the initial build. Medicines are entered **manually**.
- **NO caregiver alerts.** Dropped entirely.
- Scanning (medicine box OCR, QR codes) is a **later** phase only.
- **NO interaction or duplicate-ingredient checks in the app** (decided 4 Dec 2026): a checker MedBuddy builds itself has
  no credibility users can trust. It was split out into the standalone project
  `C:\Users\SUPRIT BORKAR\Downloads\CODING\medbuddy-interactions` (MIT code, DDInter data CC BY-NC-SA, local git, no
  remote yet). Migration `0007` dropped `interaction_rule`, `interaction_review` and `medication.check_outcome`.
- **No scraping Tata 1mg** or other pharmacy sites (their terms forbid it). The catalogue is the existing dataset plus
  "Not listed"; official lists (Jan Aushadhi, NPPA, CDSCO) may be added later.

## Scope (in order of importance)

1. **Manual medicine entry** — search box with autocomplete → user picks the exact product → confirms ingredients.
2. **Scheduler & reminders** — schedules, taken/skipped/missed logging, snooze. Deterministic, never AI-driven.
3. **Medication timeline** — current and past medicines, adherence history, health journal.
4. **Expiry & batch tracking** — built; where it goes next is still to be discussed with the user.
5. **Later:** box OCR (Google ML Kit, on-device, free) and Schedule H2 QR-code parsing.

---

## Non-negotiable safety rules

- Never show "safe". Batch checks use exactly `ALERT_FOUND` / `NO_ALERT_FOUND_IN_CHECKED_SOURCES` / `NOT_CHECKED`.
- Every alert must come from a **stored, sourced record** (source, source record ID, dataset version). An LLM must
  never decide that an alert exists or invent ingredients.
- Never silently guess what a medicine contains. Fuzzy matches are suggestions; the **user confirms**.
- Don't merge different salts, release forms, routes or products just because names look similar.
- The app gives decision support only. It never tells users to start/stop/change medicines; it says "consult your doctor or pharmacist".
- Use synthetic data only. No real patient data.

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
batch_alert (brand, batch_no, alert_type NSQ|SPURIOUS|RECALL, reason, source, source_record_id, dataset_version)
dataset_version (id, source, version, imported_at, licence_note)
-- personal layer (single user for now, no auth)
medication (id, product_id, status active|stopped, start_date, end_date, batch_no, expiry_date,
            dose_text, times[] "HH:MM" Asia/Kolkata)
dose_log (medication_id, scheduled_for, status taken|skipped|snoozed, snoozed_until)   -- "missed" is derived
```
Also: `product.search_name` (normalised brand, trigram-indexed), `product.composition_text` (what the user typed for
"Not listed"), `product_ingredient.part_used` (Ayurvedic; amounts in `part` units are proportions).

## Medicine matching flow

1. Normalise text: lowercase, strip words like "tablet", "IP", "mg".
2. Exact match on product name or alias.
3. Otherwise fuzzy search with `pg_trgm`, return the top 5 candidates.
4. User picks one.
5. If none fits → "Not listed" → user types the composition from the pack → product saved as `UNVERIFIED`.
6. "Not listed" entries go into a review queue; verified ones become catalogue products.

Hard cases to test: Pan 40 vs Pan-D (adds domperidone); Combiflam (ibuprofen + paracetamol);
salt forms; diclofenac gel vs tablet; typos like "amoxycillin";
Ayurvedic classical formulations (Triphala = amalaki + bibhitaki + haritaki).

## Data sources

- **Ingredients seed:** most-prescribed molecules; the National List of Essential Medicines and the Jan Aushadhi product list are free starting points.
- **Indian brands:** for prototyping only, scraped Indian-medicine datasets (unclear licence, has errors — never treat as verified).
  In use: `indian_medicine_data.csv` (~254k rows) from github.com/junioralive/Indian-Medicine-Dataset in
  `data/raw/india_medicines/`, imported by `app/catalogue.py` as UNVERIFIED products (`product.source =
  IN_MEDICINE_DATASET`, composition text only, no ingredient links). It keeps **at most two** composition parts, so
  3+-drug products are cut off (its "Akt 4 Kit" lists 2 of 4 drugs). There is no free API for Indian brands.
- **Ayurvedic formulations:** Ayurvedic Formulary of India / Ayurvedic Pharmacopoeia of India. Enter manually with herb, part used and proportion.
- Raw downloads stay in `data/raw/` and are not committed if their licence forbids redistribution.

---

## Repository layout & commands

```
backend/    FastAPI app (app/), Alembic (alembic/), pytest (tests/)
  app/models.py  matching.py  schedule.py  batches.py  main.py  seed.py  catalogue.py
mobile/     Expo app. Routes in src/app/ (tabs: Summary, Medicines, Timeline; add/ flow; medication/[id])
  e2e/flows/*.ad  agent-device test scripts     e2e/run.mjs  runner (resets DB per flow)
design/     concept screens the UI follows
docs/bug-reports/  one folder per fixed bug (README + reported/before/after screenshots), written by the
            test-driven-development skill (.claude/skills/) — use it whenever the user pastes a broken screen
.mcp.json   registers the agent-device MCP server for Claude Code
```

Run (Windows, from the repo root; each in its own terminal):
```
docker compose up -d
cd backend && python -m venv .venv && .venv\Scripts\pip install -r requirements.txt
.venv\Scripts\alembic upgrade head && .venv\Scripts\python -m app.seed      # add --reset to wipe personal data
.venv\Scripts\python -m app.catalogue          # optional, ~80 s: India catalogue (seed first; idempotent)
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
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
- The app finds the API on the host Metro serves from (`expoConfig.hostUri`, port 8000); `EXPO_PUBLIC_API_URL`
  overrides. A real phone needs the Windows Firewall rule "MedBuddy API (dev)" (inbound TCP 8000, LocalSubnet;
  added 3 Dec 2026) because the Wi-Fi is a Public network. Without it requests are dropped silently (10 s timeout).
- The agent-device daemon needs `adb` on its PATH (`%LOCALAPPDATA%\Android\Sdk\platform-tools`); if MCP `open`
  says "adb not found", start the daemon from a shell that has it (e.g. run one CLI `open` with PATH set).
- agent-device types through its own invisible test keyboard, so the soft keyboard never shows. To see keyboard
  layout bugs: `adb shell ime set com.google.android.inputmethod.latin/com.android.inputmethod.latin.LatinIME`
  and type with `adb shell input text` (agent-device `type` fails while Gboard is active; `open` switches back).
- If adb hangs and the emulator log says "A device attached to the system is not functioning", the emulator is
  wedged: stop qemu/adb and cold-boot with `-no-snapshot-load`, then redo `adb reverse tcp:8081 tcp:8081` and
  `adb reverse tcp:8000 tcp:8000` (needed whenever Metro reports 127.0.0.1 as its host).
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

Built: data model + catalogue, manual entry + autocomplete + "Not listed", schedules and reminders, timeline +
journal, batch/expiry tracking. Next (ask first): the batch feature's direction, more official catalogue sources,
Ayurvedic formulations, then box OCR (ML Kit) and QR parsing.

## Working conventions

- Keep confirmed decisions separate from ideas; ask before expanding scope.
- Small, tested steps. Run tests before saying something works.
- Update the "Current status" section below as phases complete.

## Current status (4 Dec 2026)

Phases 1–5 are built in a first version. Phase 6 (OCR/QR) is not started, as decided.
- Backend: schema + migration `0001`, matcher, `check_interactions` (n-1 pairs on add, base moiety, class rules,
  duplicates with per-dose totals, unverified → UNABLE_TO_ASSESS), meds/doses/summary/timeline/review-queue APIs.
  29 pytest tests cover the hard cases (Pan 40 vs Pan-D, Combiflam, Dolo + Crocin, salt forms, diclofenac gel vs
  tablet, amoxycillin, Triphala, herb–drug, pair order, DDInter import).
- Seed (`app/seed.py`): 55 allopathic molecules (+ salt forms), 20 Ayurvedic herbs, 60 Indian brands, 9 classical
  formulations, 37 hand-written rules. **All dev-only**: rules are `MEDBUDDY_SEED`/UNREVIEWED and shown in the app as
  "Not yet clinically reviewed"; brand compositions need pharmacist verification.
- DDInter: see milestone 4 below (real CSVs imported, licence CC BY-NC-SA 4.0 checked).
- Mobile: all four tabs + add flow + "Not listed" + medicine detail (schedule, batch, expiry, finish) + daily local
  reminders. tsc and expo lint clean. 3 agent-device flows pass on the Android emulator.
- 3 Dec 2026: India catalogue imported (243,537 unverified products; migration `0002` adds `product.source`;
  review queue only lists catalogue products someone takes; search rewritten to use the trigram index, 6–170 ms).
  Seed gained the 4 TB drugs, a complete AKT-4 Kit and a rifampicin + anticoagulants rule (31 tests). Mobile:
  charcoal dark palette + navigation theme (tab icons were invisible), loading/error/retry states, fixed the
  "Not listed" composition box (its style override made the text black on black). Checked in dark mode on the emulator.
- 3 Dec 2026 (later): UI rebuilt from design/medbuddy-concept.html — own nav row + large titles (no native
  headers), "Health app" tab icons with one colour per tab (Summary red, Medicines teal, Safety orange, Timeline
  purple), Summary dose ring + one-tap check circles, Safety findings with stripe/facts/source rows. Timeline is
  now a 16-week dose calendar (tap a day for its doses) + health journal (doctor visits, labs, pharmacy, notes:
  `journal_event`, migration `0003`, `/journal` API, `app/journal/new.tsx`) + share-with-doctor. Reminder times and
  expiry use `components/WheelPicker.tsx`; expiry is month/year by default (stored as the month's last day).
  Keyboard fix in `Screen` (KeyboardAvoidingView). 34 pytest, 4 agent-device flows (04 is read-only).
- 3 Dec 2026 (latest): floating glass tab bar (`components/GlassTabBar.tsx`, expo-blur + gradient sheen; Android blurs the
  focused screen's `BlurTargetView` registered by `Screen`) with glossy SVG tab icons (`components/TabIcon.tsx`).
  Settings (`app/settings.tsx`, opened from the Summary avatar): name + avatar colour, appearance (Automatic/Light/Dark
  via `Appearance.setColorScheme`), dose reminders on/off, snooze length, haptics, server connection check. Stored in
  AsyncStorage (`lib/settings.tsx`), phone only. Pickers got accent colours, haptic ticks, fades and live previews
  (time-of-day sky card, expiry status card). liquidGL is a WebGL web library, so it is not used in the native app.
- Design system "Paper & Glass" (`design/medbuddy-style.md` + `.html`, approved) is applied app-wide: tokens in
  `lib/theme.ts` (colours, `type`, `space`, `radius`, `elevation`), components in `components/ui.tsx` (`T`, `Icon` =
  Lucide map, `Badge`, `Chip`, …), 3D tab icons in `TabIcon.tsx`. No blue; red/amber/green/gray = meaning only.
- Batch alerts: `batch_alert` table (migration `0004`), `app/batches.py` (exact brand + batch match; ALERT_FOUND /
  NO_ALERT_FOUND_IN_CHECKED_SOURCES / NOT_CHECKED, never "safe"), CSV importer for CDSCO NSQ/spurious lists. Seeded
  alerts are SYNTHETIC (MEDBUDDY_SEED dev-batch-1). Shown on add (live), result, medicine detail, list, Summary.
- Summary: tap a schedule time to move that dose (reminders re-sync). Reminder sync now fetches before clearing
  (a failed fetch used to wipe every alarm).
- Interaction tracker upgrade (branch `feat/interaction-tracker`), milestone 1 (W3): migration `0005` adds nullable
  `citation_text`, `citation_url`, `pmid`, `licence`, `reviewed_by`, `reviewed_on` to `interaction_rule`; each finding's
  `source` carries them; SafetyReport shows "View source" (`interaction-N-view-source`) and "Reviewed by"
  (`interaction-N-reviewer`). Seed rules stay uncited/UNREVIEWED. 44 pytest.
  Milestone 2 (W5): every interaction finding has Share (RN `Share`: pair, text, severity/evidence, source,
  disclaimer). "Reviewed with my doctor": `interaction_review` (migration `0006`, cascades with medication),
  `POST/DELETE /interaction-reviews`, `app/reviews.py` (`review_state`: stale on dose/time change, new medicine, rule
  severity/dataset change, 12 months). Findings gain `rule_id`, `a/b.medication_id`, `review`. Outcome stays
  INTERACTION_FOUND; a current note shows a calm "You noted" card (Safety tab only; form `app/review/new.tsx`).
  Flow `08-review-with-doctor.ad` passes (run against `medbuddy_test` via a second API, not the dev DB). 51 pytest.
  Milestone 3 (W1): `app/composition.py` parses catalogue composition text (mg/mcg/g/IU/%, per-ml) and suggests
  ingredients via `matching._ingredient_ids(..., base=False)` (salt forms stay separate), with flags (fuzzy, no match,
  salt not given, amount missing, kit / more strengths in the name than parts). `GET /review-queue/{id}/suggest` is
  read-only and returns `proposed_verify`; only `POST /review-queue/{id}/verify` links ingredients. 20 common brands
  checked: no wrong mapping; 3 ready, the rest flagged (mostly salt not given, or drug missing from the seed:
  tinidazole, metronidazole, ranitidine, norfloxacin, fluconazole, etofylline, theophylline). No reviewer UI. 57 pytest.
  Milestone 4 (W2), 4 Dec 2026: real DDInter CSVs downloaded to `data/raw/ddinter/` (8 files; header matched; DDInter
  1.0, last update 2020-09-04; licence CC BY-NC-SA 4.0 per /terms/). `backend/data/ddinter_mapping.csv`: 141 rows,
  138 verified (3 herbs left `no` pending expert review). Importer keeps the most severe level when files disagree
  and sets licence/citation/URL on every rule. 3008 DDInter rules imported into the dev DB, all UNREVIEWED.
  Must-alert list `app/must_alert.py` (Phansalkar 2012 Table 2, PMID 22539083): 14 pairs (QT pair skipped) expanded
  to 382 ingredient rules, 84 new ingredients, loaded by `seed()`. Unreviewed rules still give INTERACTION_FOUND
  (user decided 4 Dec 2026). `MEDBUDDY_TEST_DDINTER=1 pytest` runs the suite with the real DDInter import too.
- 4 Dec 2026 (latest): **tracker focus.** Interaction checker removed from the app and moved to
  `medbuddy-interactions` (interactions/ddinter/must_alert/composition modules, their tests, 23 pass there). MedBuddy:
  migration `0007`, no `/check` `/safety` `/interaction-reviews` `/review-queue/{id}/suggest`; `POST /medications`
  returns the medication; no Safety tab (3 tabs), no SafetyReport / review / add-result screens; after adding, the app
  opens the medicine's detail screen. Flows 08/09 deleted, 01 is now `01-add-medicine.ad`. 29 pytest.
  The history above describes the removed checker; it is kept for context only.
- Not done: more ingredients / 20–30 formulations (needs NLEM / AFI source entry), reviewer UI for the review queue
  (API only), auth/multi-user, iOS run (needs a Mac).
