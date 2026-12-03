# A medicine added by mistake cannot be deleted

| | |
|---|---|
| Date | 2026-12-03 |
| Screen | Medicines → medicine detail |
| Status | Fixed |
| Severity | Major (a wrong entry stays in the list, timeline and safety checks for good) |

## What happened
"What if I add a medicine by accident and want to delete it? The only option is Mark as finished, and then it is
added to the timeline." Reproduced on the emulator: a current medicine only offers *Mark as finished* (which keeps
it in Past and on the Timeline), and a finished one, such as Telma 40, has no action at all.

## Steps to reproduce
1. Medicines → tap **Telma 40** (a finished medicine).
2. Scroll to the bottom of its page.

## Expected
A **Delete medicine** button on every medicine (current or finished) that asks for confirmation, then removes the
medicine with its schedule, reminders, dose history and timeline entries.

## Actual
No delete option anywhere; the API had no delete endpoint (`DELETE /medications/{id}` → 405).

## Root cause
Only `POST /medications/{id}/stop` existed (`backend/app/main.py`), and the detail screen
(`mobile/src/app/medication/[id].tsx`) only rendered *Mark as finished* for active medicines.

## Fix
- `DELETE /medications/{id}` → 204 (`backend/app/main.py`); dose logs go via the existing FK cascade; the timeline is
  derived from medication rows, so its entries disappear too.
- Detail screen: **Delete medicine** (danger) for current and finished medicines, behind a confirmation. The message
  for a current medicine points to *Mark as finished* when the user really took it; for a finished one it says it
  cannot be undone. Reminders re-sync after deleting. *Mark as finished* became a tonal button. New `trash` icon.
- `api.deleteMedication` in `mobile/src/lib/api.ts`.

## Verification
- `backend/tests/test_delete.py` (3 tests): failed with 405 before, pass after. Full suite: 43 passed.
- `mobile/e2e/flows/05-delete-medicine.ad`: failed before ("scroll … medication-delete moved nothing"), passes after
  (adds Crocin Advance, deletes it via the confirmation, checks it is gone). It adds its own medicine, so it never
  touches the user's list.
- `npx tsc --noEmit` and `npx expo lint` clean. Checked on the Android emulator with agent-device; Telma 40 was left
  in place (Cancel pressed).

## Evidence
| Before | After | Confirmation |
|---|---|---|
| ![](before.png) | ![](after.png) | ![](after-confirm.png) |

## Follow-ups
The confirmation is Android's own dialog (white, blue buttons); a themed sheet would match the design system better.
