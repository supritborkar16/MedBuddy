# Keyboard hides the fields you type into on Add Medicine

| | |
|---|---|
| Date | 2026-12-03 |
| Screen | Add Medicine → Confirm Ingredients (also medicine detail, Not Listed) |
| Status | Fixed |
| Severity | Major (batch number and expiry could not be checked while typing; Add button hidden) |

## What happened
Reported from a phone (Android, Expo Go, dark mode): "whenever I add medicine and use my keyboard to type, I cannot
scroll the screen up to see what I have typed." Reproduced on the Android emulator with Gboard: with the keyboard
open, the Batch number field, Expiry date field and the **Add and Check Safety** button sit under the keyboard,
and swiping the screen does not move them into view. The user also asked to pick reminder times with a clock-style
wheel and expiry with a pop-up that allows month and year only, instead of typing `HH:MM` and `YYYY-MM-DD`.

## Steps to reproduce
1. Medicines → Add Medicine → search "Dolo 650" → pick it.
2. Tick "This matches the composition printed on my pack".
3. Tap **Batch number** so the keyboard opens, type `DL2411`.
4. Try to scroll down to Expiry date / Add and Check Safety.

## Expected
The screen scrolls above the keyboard; every field and the button can be reached while typing.

## Actual
The scroll area keeps its full height behind the keyboard, so the lower fields and the button stay covered
(`before.png`). Times and expiry had to be typed in fixed formats.

## Root cause
`Screen` (`mobile/src/components/ui.tsx`) was a bare `ScrollView`. Expo SDK 58 draws Android apps edge-to-edge, so
the window no longer resizes when the keyboard opens; nothing shrank the scroll area, and content under the
keyboard was unreachable. Every screen with a text field used `Screen`, so all of them had the bug.

## Fix
- `Screen` wraps its `ScrollView` in `KeyboardAvoidingView behavior="padding"`. It also draws its own nav row and
  large title now (stack headers are hidden), so there is no header offset to compensate. Fixed once for every screen.
- New `components/WheelPicker.tsx`: bottom sheet with scroll wheels (tap a row also selects it).
- `components/MedForm.tsx`: "+ Other time" opens an Hour : Minute wheel; Expiry opens Month / Year / Day-if-printed.
  Day defaults to "—": the medicine then expires at the end of that month (stored as the month's last day and shown
  back as "Mar 2028"). The free-text time and date fields are gone.

## Verification
- `npx tsc --noEmit`, `npx expo lint`: clean. `pytest`: 34 passed.
- New flow `mobile/e2e/flows/04-schedule-pickers.ad` (adds a 10:00 reminder with the wheel, sets expiry Oct 2028,
  types a batch number, scrolls to the Add button): passed on the emulator. It saves nothing, so it is safe to run
  on the dev database.
- Same manual steps as above with Gboard open: Batch `DL2411` visible above the keyboard, Expiry and the button
  reachable by scrolling (`after.png`). Pickers: `expiry-picker.png`, `time-picker.png`.

## Evidence
| Reported | Before | After |
|---|---|---|
| ![](reported.jpg) | ![](before-scrolled.png) | ![](after.png) |

| Expiry picker | Time picker |
|---|---|
| ![](expiry-picker.png) | ![](time-picker.png) |

## Follow-ups
- Content scrolls under the status bar without a blur, unlike iOS. Cosmetic.
- iOS not checked (needs a Mac); `KeyboardAvoidingView` padding is the standard iOS behaviour.
