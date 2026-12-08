# MedBuddy

A personal medicine tracker for India: add medicines by hand, get dose reminders, see a timeline of what you took, and
track batch numbers and expiry. Single user, no auth, non-commercial. It started at the Solvathon 2026 hackathon
(IIIT Hyderabad CIE + Apollo Research and Innovations + THIT). The developer works on **Windows**.

Planning lives in Notion: "Healthcare Technology — Product Ideas & Opportunity Backlog" (sections 1A MedBuddy and
1B MedInt), "MedBuddy — Implementation & Planning" (still describes the old plan with the checker) and
"Claude's MedBuddy Output".

## Where MedBuddy is headed

MedBuddy is a **tracker and timeline generator**, nothing more. On 4 Dec 2026 the interaction checker was taken out:
a checker we build ourselves has no credibility users could trust. It now lives in its own project, **MedInt**
(`..\medbuddy-interactions`, MIT code, local git, no remote yet; create a GitHub repo only when asked).

Next, in order (ask before starting each one):
1. Decide the batch feature's direction with the user (it works today; what it should become is open).
2. More official catalogue sources: Jan Aushadhi, NPPA, CDSCO lists. More ingredients and 20–30 Ayurvedic
   formulations (needs NLEM / Ayurvedic Formulary of India entry by hand).
3. A reviewer screen for "Not listed" products (the API exists, there is no UI).
4. Later only: medicine-box OCR (Google ML Kit, on device) and Schedule H2 QR parsing.

## Decisions that are not in the code (do not undo without asking)

- No prescription scanner/OCR and no caregiver alerts. Medicines are entered manually.
- No interaction or duplicate-ingredient checks in MedBuddy, not even "simple" ones. If a user should see one later,
  it comes from MedInt after a clinician has reviewed its rules.
- No scraping Tata 1mg or any pharmacy site, not even names (their terms forbid it). The catalogue is the open
  dataset below plus "Not listed".
- Stays non-commercial. Flag any idea (ads, paid tier) that would change that.
- Decision support only: never tell users to start, stop or change a medicine; say "consult your doctor or pharmacist".
- Never guess what a medicine contains. Fuzzy matches are suggestions the user confirms. Don't merge different salts,
  release forms, routes or products because the names look alike.
- A batch alert must come from a stored, sourced record (source, record ID, dataset version). An LLM never decides an
  alert exists. Synthetic data only, no real patient data.
- UI follows the approved "crimson dark" design system in `design/redesign/` (8 Dec 2026; Paper & Glass is retired):
  `app.html` is the spec and mockup board, `mb-app*.css` the tokens, `index.html` the showcase site (`assets/` is its
  runtime). Open the pages through a local server (`npx serve design/redesign`), not `file://`. Warm
  near-black with a soft glow (flat in Settings), crimson only where you act, amber for running out or late, mint for
  taken; crimson-capsule nav bar with three tabs (Home, Medicines, Timeline) and no plus button; dose tokens are the
  form's glyph on a colour the user picks, with the time always written beside it.
  The app is built on it (8 Dec 2026): tokens and fonts in `lib/theme.ts`, parts in `components/ui.tsx`
  (`Token`/`MedToken` dose tokens, `Segmented`, `Pill` tones), nav bar `components/TabBar.tsx`. Dark only.

Checked by `backend/tests/test_repo_rules.py` (so not repeated here): no "safe"/"safety" wording, no checker code, the
three batch outcomes match between API and app, every interactive element has a `testID`, `.ad` flows wait before
each press/fill. `npm run e2e` refuses to reset anything but a `*test*` database.

## Data

`indian_medicine_data.csv` (~254k rows, github.com/junioralive/Indian-Medicine-Dataset, unclear licence, has errors)
in `data/raw/india_medicines/`, imported by `app/catalogue.py` as 243,537 UNVERIFIED products. It keeps at most two
composition parts, so 3+-drug products are cut short. The seed (`app/seed.py`) holds 55 molecules, 20 herbs, ~80 brands
and 9 classical formulations, all unverified until a pharmacist checks them. Batch alerts in the seed are SYNTHETIC.

## Run (Windows, repo root, one terminal each)

```
docker compose up -d                                   # Postgres on 5433, plus medbuddy_test for pytest
cd backend && python -m venv .venv && .venv\Scripts\pip install -r requirements.txt
.venv\Scripts\alembic upgrade head && .venv\Scripts\python -m app.seed      # --reset wipes personal data
.venv\Scripts\python -m app.catalogue                  # optional, ~80 s
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
.venv\Scripts\python -m pytest -q
cd mobile && npm install && npx expo start             # then: npx tsc --noEmit ; npx expo lint
npm run e2e                                            # API must run with DATABASE_URL=...medbuddy_test
```

## Dose alarms need the dev build (8 Dec 2026)

Reminders ring like a clock alarm (alarm volume, looping until answered, full-screen over the lock screen) through the
local native module `mobile/modules/medbuddy-alarm` (AlarmManager `setAlarmClock` + insistent full-screen notification
opening `medbuddy://alarm` → `src/app/alarm.tsx`). Expo Go can't load it and falls back to one expo-notifications chime.
Build the dev app (`com.medbuddy.app`) from a copy at `C:\mb`, because the spaced, long path breaks the NDK/CMake build:
```
robocopy mobile C:\mb /MIR /XD node_modules .expo artifacts C:\mb\android   # then: cd C:\mb && npm ci
# once: New-Item -ItemType Junction C:\AndroidSdk -Target $env:LOCALAPPDATA\Android\Sdk  (SDK path without a space)
$env:ANDROID_HOME="C:\AndroidSdk"; $env:JAVA_HOME="C:\Program Files\Android\Android Studio\jbr"
$env:JAVA_TOOL_OPTIONS="-Djdk.net.unixdomain.tmpdir=C:\tmp\jdk"; cd C:\mb; npx expo prebuild -p android   # sdk.dir=C\:\AndroidSdk
cd android; .\gradlew app:assembleDebug -PreactNativeArchitectures=x86_64     # ~15 min first time, then ~2 min
```
Install `C:\mb\android\app\build\outputs\apk\debug\app-debug.apk` with agent-device `install`; it loads JS from
Metro in the normal `mobile` folder (entry `mobile/index.js`), so rebuild only when native code changes. Don't use
`subst` (autolinking resolves real paths) and don't test alarms after agent-device `close` (a force-stop cancels them).

## Device testing: agent-device only

Verify every UI change on the Android emulator with agent-device (MCP server in `.mcp.json`, CLI 0.21.x). Never fall
back to raw `adb shell`, screencaps or `adb input`; if agent-device can't run, stop and tell the user.
Read `agent-device help workflow | react-native | scripting | debugging` instead of guessing flags.

```
agent-device open host.exp.exponent "exp://127.0.0.1:8081?__expo_disable_fab=1&__expo_disable_onboarding=1" --platform android --relaunch --session medbuddy
```

What this machine needs:
- `adb` is not on PATH. Before CLI calls set `ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk` and put its `platform-tools`
  and `emulator` folders on PATH. If MCP `open` says "adb not found", start the daemon once from such a shell.
- The emulator is `Medium_Phone_API_37.0`; agent-device doesn't list it while it is off, so start it with
  `emulator -avd Medium_Phone_API_37.0 -no-snapshot-save`. If `adb devices` says "unauthorized" or the log says
  "A device attached to the system is not functioning", cold-boot with `-no-snapshot-load`.
- The app finds the API on Metro's host, port 8000 (`EXPO_PUBLIC_API_URL` overrides). When Metro reports 127.0.0.1,
  the emulator needs `adb reverse tcp:8081 tcp:8081` and `tcp:8000 tcp:8000`; `10.0.2.2` hangs on this host.
  A real phone needs the Windows Firewall rule "MedBuddy API (dev)" (inbound TCP 8000, LocalSubnet).
- Always pass `--session`. "Pixel Launcher isn't responding" dialogs: dismiss with agent-device `alert`.
- "Made no startup progress": kill orphaned `agent-device\dist\src\internal\daemon.js` node processes and delete
  `~/.agent-device/daemon.json`, then retry after the emulator has booted.
- agent-device types with its own invisible keyboard, so the soft keyboard never shows.
- Expo Go 58 throws from `setNotificationChannelAsync`; reminders use the default channel there.

## QA is done by OpenCode, not by you

OpenCode (instructions in `AGENTS.md`) runs the emulator and files bugs as GitHub issues labelled `qa-found`. Your
side: `gh issue list --label qa-found`, read the issue text (open its images only if the text isn't enough), fix it
test-first on a branch, run pytest + tsc + lint, push, then comment the branch name and swap the label to
`ready-for-qa`. Don't start the emulator yourself unless the user asks.

## Working rules

- Small tested steps; run pytest, tsc and lint before saying something works.
- GitHub work goes through `gh` (`C:\Program Files\GitHub CLI\gh.exe`, repo supritborkar16/MedBuddy): one command per
  action. **Never use the Chrome extension for GitHub.** No doc files for evidence; screenshots go on `qa-evidence`.
- Keep steps few: batch actions, no wait/poll loops, and say what extra verification costs before doing it.
- Don't commit, push, merge or close issues without the user's yes.

## History

- 3 Dec 2026: phases 1–5 built (catalogue + matcher, manual entry with "Not listed", schedules and reminders,
  timeline + health journal, batch/expiry); India catalogue imported; Paper & Glass applied app-wide (floating glass
  tab bar, 3D tab icons, wheel pickers, Settings); batch alerts; delete with confirmation; themed confirm sheet;
  reminder presets.
- 4 Dec 2026: interaction tracker upgrade (DDInter import, citations, "reviewed with my doctor", composition
  parser) and fixes #13, #14, #15 (PR #16). Same day: pivot to a tracker. Checker moved to MedInt, migration `0007`
  dropped its tables, Safety tab removed (three tabs: Summary, Medicines, Timeline), adding a medicine opens its
  detail screen (PR #17, based on #16).
- 8 Dec 2026: dose alarms (native module + dev build); search-to-add on Medicines; saving returns Home;
  composition folds after confirming; progress card above the missed-dose card.
- 8 Dec 2026: crimson dark redesign of the whole app (PR #19 spec): Home (next dose time / Today dial, dose sheet,
  missed-dose card), Medicines (search, Current / Past / Expiry), Timeline (crimson heat map, changes and visits),
  per-medicine colours, Settings Look (glow / flat). Avatar, name, light mode and time-move on Home removed.
- 7 Dec 2026: PR #17 merged into `main` (includes #16). QA handed to OpenCode via GitHub issues (`AGENTS.md`).
- 6 Dec 2026: CLAUDE.md rewritten; rules that code can check moved into `test_repo_rules.py`. Checker leftovers
  removed: migration `0008` drops `drug_class`, `ingredient_class`, `external_id`; seed has no drug classes; DDInter
  mapping, the Safety tab's shield icon and unused icons deleted.
