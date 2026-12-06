# Medicine detail form: expiry field and action buttons don't match the design system (#5)

| | |
|---|---|
| Date | 2026-12-03 |
| Screen | Medicine detail (Schedule form + actions); Add Medicine → Confirm uses the same MedForm |
| Status | Fixed |
| Severity | Minor (cosmetic; every action still works) |

## What happened
GitHub issue #5: the bottom of the form looks like two design systems. The Expiry row sits right on top of Save,
the three buttons are stacked with no hierarchy, and the text inputs and the expiry row look like different components.
Reproduced on the Android emulator (Voveran SR 100) in light and dark mode. While switching themes a fourth defect
showed up: after a theme change the Dose / Batch inputs lose their left padding (text at 13 px, the expiry row at 20 px).

## Steps to reproduce
1. Medicines → tap a current medicine.
2. Scroll to the bottom.
3. Switch the system theme (light ↔ dark) and look at the Dose and Batch fields.

## Expected
One field style for every input, a clear gap between the last field and the actions, primary (Save) vs tonal
(Mark as finished) vs danger (Delete, red) hierarchy — Paper & Glass, `design/medbuddy-style.md` "Buttons".

## Actual
8 px between Expiry and Save, Save / Mark as finished / Delete 8 px apart as one stack. Expiry label 4 px from its box,
text fields 6 px; text fields had no fixed height (expiry row 50 px). After a theme switch the inputs' text jumped left.

## Root cause
- `mobile/src/app/medication/[id].tsx` rendered the buttons straight into the Screen's 8 px gap, no grouping.
- `mobile/src/components/MedForm.tsx` expiry block used `gap: 4` (Field uses 6).
- `mobile/src/components/ui.tsx` `Field`: background was on the `TextInput` itself. Android rebuilds a TextInput's
  background drawable when its background colour changes and resets the padding with it.

## Fix
- Detail screen: Save + Mark as finished in one group with `space.lg` above it; Delete in its own block `space.xl`
  below. Button colours were already per spec (Danger = Well fill, red text) and are unchanged.
- Confirm screen: same `space.lg` before "Add and Check Safety".
- `MedForm`: expiry label gap 6, same as every Field.
- `Field`: the box (background, radius, shadow) is a wrapping View; the TextInput is transparent with `minHeight: 50`,
  the same height as the expiry row.

## Verification
- `npx tsc --noEmit`, `npx expo lint`: clean.
- agent-device `07-confirm-layout.ad` (new) and `04-schedule-pickers.ad` pass.
- Before/after screenshots, light and dark, on the emulator; theme switched both ways after the fix, padding holds.

## Evidence
| | Before | After |
|---|---|---|
| Light | ![](before-light.png) | ![](after-light.png) |
| Dark | ![](before-dark.png) | ![](after-dark.png) |

The issue description has its own screenshots (reported on GitHub); they are not copied here.

## Follow-ups
None.
