# Reminder-time and expiry pickers look different

| | |
|---|---|
| Date | 2026-12-03 |
| Screen | Add / edit medicine → Reminder time and Expiry date pickers |
| Status | Fixed |
| Severity | Minor (visual consistency) |

## What happened
"The expiry date picker has more colour and personality, while the reminder time one is all gray." The user asked
for a day / evening / night emoji on the time picker, and seasons on the expiry picker. Reproduced: the time preview
was a grey card with a grey badge; the expiry preview had a green status badge.

## Steps to reproduce
1. Medicines → Dolo 650 → **Other time** → look at the preview card.
2. Cancel → **Expiry date** → look at the preview card.

## Expected
Both previews share one design with personality: an emoji and a soft tint for the time of day (🌅 morning,
☀️ afternoon, 🌇 evening, 🌙 night) and for the expiry month's season, while expiry status keeps its meaning colours.

## Actual
Time: grey card, grey icon tile. Expiry: grey card, coloured status badge. Different weight, different personality.

## Root cause
`TimePreview` used an ink badge and `ExpiryPreview` a semantic-colour badge inside the same neutral card
(`mobile/src/components/WheelPicker.tsx`), so only one of them had colour.

## Fix
One `Preview` component for both (`WheelPicker.tsx`): a mood tint gradient + emoji tile + value + subtitle.
- Time of day: Morning 05–12 🌅, Afternoon 12–17 ☀️, Evening 17–21 🌇, Night 🌙.
- Expiry month by India's seasons (IMD): Winter Dec–Feb ❄️, Summer Mar–May 🌞, Monsoon Jun–Sep 🌧️,
  Post-monsoon Oct–Nov 🍂. The status ("Good for 10 months", "Expires in 12 days", "Already past") is a pill in
  green / amber / red, so meaning colours are unchanged.
- The Reminder-time title badge is now indigo, like the expiry title's amber badge.
Tints are translucent, so they work in light and dark mode. Documented as decorative, pickers only.

## Verification
- Visual bug: the before screenshots are the failing check.
- On the emulator (agent-device): 9:00 AM → "Morning dose" 🌅; 7:00 PM → "Evening" (read from the accessibility
  snapshot); expiry Oct 2027 → "Post-monsoon" 🍂 with a green "Good for 10 months" pill.
- `npx tsc --noEmit`, `npx expo lint` clean.

## Evidence
| Reported (time) | Reported (expiry) | Before (time) | Before (expiry) |
|---|---|---|---|
| ![](reported-time.jpg) | ![](reported-expiry.jpg) | ![](before-time.png) | ![](before-expiry.png) |

| After (morning) | After (evening) | After (expiry) |
|---|---|---|
| ![](after-time.png) | ![](after-time-evening.png) | ![](after-expiry.png) |

## Follow-ups
Light-mode screenshots not taken this round (the tints are translucent, so they should read on cream too).
