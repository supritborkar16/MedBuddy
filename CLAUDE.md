# MedBuddy

A personal medicine tracker for India: add medicines by hand, get dose reminders, see a timeline of what you took, and
track batch numbers and expiry. Single user, no auth, non-commercial. It started at the Solvathon 2026 hackathon
(IIIT Hyderabad CIE + Apollo Research and Innovations + THIT). The developer works on **Windows**.

Planning lives in Notion: "Healthcare Technology — Product Ideas & Opportunity Backlog" (sections 1A MedBuddy and
1B MedInt) and "Claude's MedBuddy Output".

## Where MedBuddy is headed

MedBuddy is a **tracker and timeline generator**, nothing more. On 4 Dec 2026 the interaction checker was taken out:
a checker we build ourselves has no credibility users could trust. It now lives in its own project, **MedInt**
(`..\medbuddy-interactions`, MIT code, local git, no remote yet; create a GitHub repo only when asked).

**Going fully offline (decided 11–12 Dec 2026; plan: Claude Doc "MedBuddy fully offline plan",
https://claude.ai/artifact/KBJHsRdddTX2qnF7gpPHeq).** No server: a read-only `catalogue.db` (built by
`tools/build-catalogue/`) ships in every APK, and an encrypted `personal.db` holds the user's data on the phone. Seven
phases (ask before each): 1 decisions, 2 catalogue.db, 3 local data layer + TypeScript port (`mobile/src/lib/core`,
`mobile/src/lib/db`, tests in `mobile/test`, `npm test`), 4 switch screens to local data, 5 SQLCipher + offline build,
6 delete the backend, 7 in-app updater + GitHub Release v1.0. Phases 1–6 are done (12 Dec 2026): the app has no server.
Decisions: the full ~312k catalogue ships in the APK (kept out of git; licence still a takedown risk); code is MIT;
GitHub Releases first, then IzzyOnDroid/F-Droid, Play later; the hosted API (Vercel `medbuddy-api` + Supabase) is
dropped once the user's data is moved by Back up now → Restore; the update check against GitHub Releases is on by
default (at most once a day, can be turned off) and `updates.ts` is the only code allowed on the network; "Not
listed" review is a maintainer tool, users share entries only if they choose. Release builds ship no synthetic
batch alerts.

Later, after v1.0: more official catalogue sources (Jan Aushadhi, NPPA, CDSCO lists), 20–30 Ayurvedic formulations,
the batch feature's direction, and (later only) medicine-box OCR and Schedule H2 QR parsing.

## Decisions that are not in the code (do not undo without asking)

- No prescription scanner/OCR and no caregiver alerts. Medicines are entered manually.
- No interaction or duplicate-ingredient checks in MedBuddy, not even "simple" ones. If a user should see one later,
  it comes from MedInt after a clinician has reviewed its rules.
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
  There is no Add button: medicines are added from the Medicines search (`search-add.html`, 9 Dec 2026).

Checked by `mobile/test/repo-rules.test.ts` (so not repeated here): no "safe"/"safety" wording, no checker code, the
three batch outcomes match between types and core, only `updates.ts` may use the network, every interactive element
has a `testID`, `.ad` flows wait before each press/fill.

## Data

The catalogue is the merged set in `..\Scraping\dataset\indian_medicines.db` (~312k products, full compositions;
its README has provenance and licence, which is still undecided for a store release), read by `tools/build-catalogue/medcat/catalogue.py`
as UNVERIFIED products with source `CATALOGUE`. No outside site's name is stored or shown. Supabase project
`lrordyuqvuzchryvagel` holds an older, smaller copy that the app does not use. The seed (`tools/build-catalogue/medcat/seed.py`) holds 55 molecules, 20 herbs, ~80 brands
and 9 classical formulations, all unverified until a pharmacist checks them. Batch alerts in the seed are SYNTHETIC.

## Run (Windows; no Python, Docker or server needed)

```
cd mobile && npm install && npx expo start             # then: npm test ; npx tsc --noEmit ; npx expo lint
npm run e2e                                            # every flow, each from an empty personal.db (/--/dev-reset)
```
`mobile/assets/catalogue.db` (73 MB, not in git) must exist; rebuild it, or the committed test copy
`mobile/test/catalogue-seed.db` after a seed change, with the builder (needs Python + SQLAlchemy only):
```
python -m venv tools\build-catalogue\.venv ; tools\build-catalogue\.venv\Scripts\pip install -r tools\build-catalogue\requirements.txt
tools\build-catalogue\.venv\Scripts\python tools\build-catalogue\build.py            # --synthetic for dev batch alerts
tools\build-catalogue\.venv\Scripts\python tools\build-catalogue\build.py --seed-only --synthetic --out mobile\test\catalogue-seed.db
```
Data: `personal.db` is SQLCipher-encrypted in dev/release builds (key in the Android Keystore via expo-secure-store;
Expo Go's plain SQLite leaves it unencrypted). Backups are AES-GCM files locked with the user's password; old plain
backups still restore. The offline APK: `MEDBUDDY_OFFLINE=1` before `expo prebuild` blocks the INTERNET permission
(`app.config.js`); Auto Backup is off. Reminders, expiry and running-low notes all come from the native module, so
Expo Go has no reminders at all.

Release (phase 7, step A): `tools\release.ps1` builds and signs both APKs in `C:\mbr`, writes SHA256SUMS, and with
`-Publish -Notes "..."` makes the GitHub Release the updater reads. The keystore and its password are the user's
(env vars, never in a file); back the keystore up, or installed copies can never update in-app.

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
- When Metro reports 127.0.0.1, the emulator needs `adb reverse tcp:8081 tcp:8081`; `10.0.2.2` hangs on this host.
  The first launch copies the 73 MB catalogue out of the bundle (about a minute over Metro).
- Always pass `--session`. "Pixel Launcher isn't responding" dialogs: dismiss with agent-device `alert`.
- "Made no startup progress": kill orphaned `agent-device\dist\src\internal\daemon.js` node processes and delete
  `~/.agent-device/daemon.json`, then retry after the emulator has booted.
- agent-device types with its own invisible keyboard, so the soft keyboard never shows.

## QA is done by OpenCode, not by you

OpenCode (instructions in `AGENTS.md`) runs the emulator and files bugs as GitHub issues labelled `qa-found`. Your
side: `gh issue list --label qa-found`, read the issue text (open its images only if the text isn't enough), fix it
test-first on a branch, run `npm test` + tsc + lint, push, then comment the branch name and swap the label to
`ready-for-qa`. Don't start the emulator yourself unless the user asks.

## Working rules

- Small tested steps; run `npm test`, tsc and lint before saying something works.
- GitHub work goes through `gh` (`C:\Program Files\GitHub CLI\gh.exe`, repo supritborkar16/MedBuddy): one command per
  action. **Never use the Chrome extension for GitHub.** No doc files for evidence; screenshots go on `qa-evidence`.
- Keep steps few: batch actions, no wait/poll loops, and say what extra verification costs before doing it.
- Don't commit, push, merge or close issues without the user's yes.
