# Reminder time presets are hard-coded (#3)

| | |
|---|---|
| Date | 2026-12-03 |
| Screen | Add / edit medicine → Reminder times; Settings |
| Status | Fixed |
| Severity | Minor (Other time works, but every medicine starts from 08:00 / 14:00 / 21:00) |

## What happened
GitHub issue #3: the add form always offers 08:00 / 14:00 / 21:00 (`const PRESETS` in `MedForm.tsx`), and a time picked
with *Other time* is forgotten for the next medicine. Reproduced: same three chips on every medicine; Settings had no
way to change them.

## Expected
Presets not hard-coded: the user can change them, and previously used times are offered. Suggestions only (nothing
pre-selected), capped, removable. Reminders stay deterministic.

## Root cause
`const PRESETS = ['08:00', '14:00', '21:00']` in `mobile/src/components/MedForm.tsx`; no setting behind it.

## Fix (both ideas from the issue)
- `lib/settings.tsx`: `reminderPresets` (default the old three) and `recentTimes` (newest first, max 4), stored on the
  phone with the other settings. `timeChips()` = presets + recent + this medicine's times; `withRecent()` remembers a
  custom time unless it already is a preset.
- `MedForm`: chips from `timeChips()`; picking *Other time* adds it to recent.
- Settings → Reminders → **Reminder presets**: chips with × to remove (`preset-HH:MM`, `preset-remove-HH:MM`),
  **Add time** (`preset-add`) opens the time picker (`preset-picker`); **Recently used** chips with × (`recent-…`).

## Verification
- `mobile/e2e/flows/06-reminder-presets.ad`: adds a 10:00 preset in Settings, finds `time-10:00` on the add form
  (Crocin Advance, never saved), removes the preset. Failed before (no `preset-add`), passes after.
- `npx tsc --noEmit`, `npx expo lint` clean.

## Evidence
| Before (add form) | After (Settings) |
|---|---|
| ![](before.png) | ![](after.png) |

## Follow-ups
None.
