# Remove unnecessary scrolling; title slides under the status bar (#8)

| | |
|---|---|
| Date | 2026-12-03 |
| Screen | Every screen (shared `Screen` component) |
| Status | Partly fixed (see Follow-ups) |
| Severity | Minor |

## What happened
GitHub issue #8: screens scroll and bounce even when they don't need to, and when they do scroll the large title slides
under the status bar (clock and icons drawn over "AKT-4 Kit" / "Voveran SR 100"). Reproduced on the emulator on the
confirm screen and the medicine detail screen.

## Steps to reproduce
1. Open any screen taller than the phone (Add → AKT-4 Kit, or a medicine's detail screen).
2. Scroll down.

## Expected
Title never under the status bar; content that fits doesn't scroll or bounce; long content still scrolls; keyboard
still never hides a focused field.

## Actual
The status-bar inset was padding inside the scroll content, so it scrolled away and content ran under the status bar.
Android showed an overscroll glow, iOS a bounce, on every screen.

## Root cause
`mobile/src/components/ui.tsx` `Screen`: `paddingTop: top + space.xs` was on the ScrollView's `contentContainerStyle`.

## Fix
- The inset moved to the `BlurTargetView` around the ScrollView: the scroll area starts below the status bar, so
  content is clipped there on every screen.
- `overScrollMode="never"` (Android) and `bounces={!!onRefresh}` (iOS keeps the bounce only where pull-to-refresh
  needs it). A ScrollView whose content fits does not scroll, so no explicit `scrollEnabled` logic is needed.
- KeyboardAvoidingView is unchanged.

## Verification
- `npx tsc --noEmit`, `npx expo lint`: clean.
- agent-device `07-confirm-layout.ad` (new: scroll to Add, scroll back, back button and title visible) and
  `04-schedule-pickers.ad` (keyboard / pickers) pass.
- Screenshots: medicine detail scrolled before, confirm screen scrolled after — content stops under the status bar.

## Evidence
| Before (title under the status bar) | After |
|---|---|
| ![](before.png) | ![](after.png) |

The issue description has its own screenshots (reported on GitHub); they are not copied here.

## Follow-ups
- "Nearly fit" tightening (compact ingredient list, primary action pinned at the bottom) not done: the AKT-4 confirm
  screen is ~1.6 screens tall with the schedule form, so it is not near-fit; pinning Add is a design decision.
- Screens walked after the fix: Summary, Medicines, Add, Confirm, Medicine detail. Settings, Safety, Timeline and
  journal were not screenshotted individually (they use the same `Screen`).
