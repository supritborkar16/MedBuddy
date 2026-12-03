# Delete / confirm pop-ups use native Alert, not the design system (#4)

| | |
|---|---|
| Date | 2026-12-03 |
| Screen | Medicine detail (Delete, Mark as finished), Timeline (delete entry), Summary (errors) |
| Status | Fixed |
| Severity | Minor (visual; the action still worked) |

## What happened
GitHub issue #4: the "Delete …?" confirmation is a stock Android `Alert.alert` (white box, blue CANCEL / DELETE),
ignoring the Paper & Glass design system. Reproduced on Brufen 400 → Delete medicine: native dialog with uppercase
blue text buttons and no testIDs.

## Steps to reproduce
1. Medicines → any medicine → **Delete medicine**.

## Expected
A themed confirm sheet from design-system tokens, light + dark, red destructive button, neutral cancel, testIDs.

## Actual
Native Android Alert (blue, white box), in every confirmation and error message.

## Root cause
Six `Alert.alert` calls: `app/medication/[id].tsx` (finish, delete), `app/(tabs)/timeline.tsx` (delete entry + error),
`app/(tabs)/index.tsx` (two errors).

## Fix
- `components/Confirm.tsx`: `ConfirmProvider` (mounted once in `app/_layout.tsx`) + `useConfirm()` →
  `await confirm({ title, message, destructive, confirm, cancel })` resolves true/false. Bottom sheet like
  `PickerSheet`: card surface, radius 30, glossy badge (red trash when destructive), `title2` + `callout`.
  testIDs `confirm-sheet`, `confirm-sheet-confirm`, `confirm-sheet-cancel`. `cancel: null` = single-button error notice.
- `Button kind="destructive"`: filled red pill (only for an irreversible confirm).
- All six `Alert.alert` calls replaced; none remain in `mobile/src`.

## Verification
- `mobile/e2e/flows/05-delete-medicine.ad` now waits for `confirm-sheet` and presses `confirm-sheet-confirm`:
  failed before ("wait timed out for selector: id=confirm-sheet"), passes after.
- `npx tsc --noEmit`, `npx expo lint` clean; backend 43 passed.
- Emulator (agent-device): themed sheet shown for a throwaway Crocin Advance; Delete removed it.

## Evidence
| Before | After |
|---|---|
| ![](before.png) | ![](after.png) |

## Follow-ups
Light-mode screenshot not taken (tokens are theme-aware).
