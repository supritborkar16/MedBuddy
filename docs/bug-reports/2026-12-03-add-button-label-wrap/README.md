# "Add and Check Safety" button label wraps and sits off-centre (#7)

| | |
|---|---|
| Date | 2026-12-03 |
| Screen | Add Medicine → Confirm Ingredients (and every Button in the app) |
| Status | Fixed |
| Severity | Minor (button still works; looks broken) |

## What happened
GitHub issue #7: on the user's phone the label breaks onto two lines ("Add and Check" / "Safety"), left-aligned inside
the pill. The emulator is wider, so at the default font it fits; at Android's accessibility-extra-large text size the
label already runs edge to edge (before.png) — one step narrower and it wraps. The same screen's tonal
"It doesn't match — enter it myself" button wraps the same way.

## Steps to reproduce
1. Medicines → Add Medicine → search "AKT-4" → AKT-4 Kit.
2. Tick "This matches…", scroll to the bottom.
3. On a narrow phone, or with a large system font size, look at the button label.

## Expected
One centred line, same component and type style as every primary button. Never a ragged wrap.

## Actual
The label could wrap, and wrapped lines were left-aligned.

## Root cause
`mobile/src/components/ui.tsx` `Button`: the label `T` had no line limit and no `textAlign`, so a too-long label
wrapped and its lines aligned left.

## Fix
`Button` label: `numberOfLines={1}`, `textAlign: 'center'`, `flexShrink: 1`. Fixed once for every button.
Tried `adjustsFontSizeToFit` first: on Android with a system font scale above 1 it mismeasures and cut the label to
"Add and Check" with room to spare, so it is not used (comment in the code). The label text stays as in the approved
design (`design/medbuddy-style.html`); on a very narrow screen with a huge font it now ends in "…" instead of wrapping.

## Verification
- `npx tsc --noEmit`, `npx expo lint`: clean.
- agent-device `07-confirm-layout.ad` (new) passes.
- Emulator at accessibility-extra-large (before/after below) and at the default "large" text size (full label, centred).

## Evidence
| Before (accessibility-extra-large) | After (same size) |
|---|---|
| ![](before.png) | ![](after.png) |

The issue description has its own screenshots (reported on GitHub); they are not copied here. Not checked on a physical narrow phone.

## Follow-ups
If the "…" shows on real phones, shorten the label in the design (e.g. "Add & check safety") — a design-spec change.
