---
name: test-driven-development
description: Fix a MedBuddy bug the user reports with a screenshot, test-first, and prove it with before/after device screenshots and a written bug report. Use whenever the user pastes a screenshot of a screen that is broken, says something "is not working", "can't", "doesn't show", or asks to fix what a screenshot shows. Also when they say "TDD" or "test-driven".
---

# Test-driven bug fixing for MedBuddy

The user's screenshot is the bug report's first evidence. Every bug ends with: a failing check that now passes,
a **before** and **after** screenshot from a device, and a bug report file. Do not say "fixed" without all three
(or say exactly which one is missing and why).

## 1. Understand and reproduce (before touching code)

1. Read the user's screenshot. Write the bug in one sentence: screen, action, what happens, what should happen.
2. Copy the user's image into the report folder as `reported.jpg` (see step 6 for the folder).
3. Reproduce it on the Android emulator **before editing any mobile file** (Metro hot-reloads every edit, so the
   "before" picture is gone once you change code):
   - Emulator: `& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -avd Medium_Phone_API_37.0 -no-snapshot-save`
     (run in background), wait for `adb shell getprop sys.boot_completed` = 1. Match the user's theme:
     `adb shell cmd uimode night yes|no`.
   - adb lives in `%LOCALAPPDATA%\Android\Sdk\platform-tools`. The agent-device daemon must be started from a shell
     with that on PATH (if MCP `open` says "adb not found", run one CLI `agent-device open ...` with PATH set).
   - Open: `agent-device open host.exp.exponent "exp://127.0.0.1:8081?__expo_disable_fab=1&__expo_disable_onboarding=1" --platform android --relaunch --session medbuddy`
   - Walk to the broken state with press/fill by `id="testID"`, then screenshot to `before.png`.
4. If it does not reproduce, stop and tell the user what you saw instead (attach the screenshot). Do not guess-fix.

## 2. Write the failing check first

Pick the cheapest check that fails for the reason the user sees:
- Backend logic or data (wrong result, missing medicine, wrong outcome): a pytest in `backend/tests/`.
  Run `.venv\Scripts\python -m pytest -q` and see it fail.
- UI behaviour (can't reach, can't see, can't tap): an agent-device flow `mobile/e2e/flows/NN-<slug>.ad`
  (first line `context platform=android`; `wait` before every press/fill). Run it alone with
  `agent-device test mobile/e2e/flows/NN-<slug>.ad --platform android --session medbuddy-e2e` and see it fail.
  Do **not** use `npm run e2e` on the dev database without asking: it runs `seed --reset`, which wipes the user's
  medicines.
- Pure visuals (colour, layout): the before screenshot is the failing check; describe the exact defect.

## 3. Fix the root cause

Fix it once, in the shared place (a component in `mobile/src/components/`, the API, the matcher), not per screen.
Keep the project's safety rules from CLAUDE.md. Every new interactive element gets a `testID`.

## 4. Verify

- `cd mobile; npx tsc --noEmit; npx expo lint` and `cd backend; .venv\Scripts\python -m pytest -q` all clean.
- Re-run the check from step 2: it must pass now.
- Repeat the exact steps from step 1 on the emulator and screenshot `after.png`. Read both images yourself and
  confirm the difference is the fix.
- Backend changes reach the phone only if the API server runs with `--reload` (or is restarted). Check before
  claiming the phone shows the fix.

## 5. Report back

Send `reported.jpg`, `before.png` and `after.png` with `SendUserFile` (status `normal`), then reply with:
"Fixed: <one line>", what you verified, and anything not verified.

## 6. Bug report file

Folder: `docs/bug-reports/YYYY-MM-DD-<short-slug>/` holding `README.md` and the three images.

```markdown
# <Short title>

| | |
|---|---|
| Date | YYYY-MM-DD |
| Screen | e.g. Add Medicine → Confirm Ingredients |
| Status | Fixed / Not reproduced / Partly fixed |
| Severity | Blocker / Major / Minor (can the user still finish the task?) |

## What happened
One paragraph in the user's words plus what you reproduced.

## Steps to reproduce
1. ...

## Expected
## Actual

## Root cause
The real reason, with file:line.

## Fix
What changed and why, files touched.

## Verification
Commands run and results; the check from step 2 (failing before, passing after).

## Evidence
| Reported | Before | After |
|---|---|---|
| ![](reported.jpg) | ![](before.png) | ![](after.png) |

## Follow-ups
Anything left, or "None".
```
