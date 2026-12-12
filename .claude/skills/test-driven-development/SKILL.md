---
name: test-driven-development
description: Fix a MedBuddy bug the user reports with a screenshot, test-first, and prove it with before/after device screenshots posted on the GitHub issue. Use whenever the user pastes a screenshot of a screen that is broken, says something "is not working", "can't", "doesn't show", or asks to fix what a screenshot shows. Also when they say "TDD" or "test-driven".
---

# Test-driven bug fixing for MedBuddy

Done means three things: a check that failed and now passes, a **before** and an **after** screenshot from the
emulator, and both posted on the GitHub issue. Don't say "fixed" without all three, or say which is missing and why.

1. **Reproduce before editing.** Write the bug in one sentence (screen, action, what happens, what should). Metro
   hot-reloads, so take the before picture first: boot the emulator and open the app as CLAUDE.md says (agent-device
   only), match the user's light/dark theme, walk there by `id=`, screenshot `before.png`. If it doesn't reproduce,
   stop and show the user what you saw. No guess-fixes.
2. **Failing check first**, the cheapest that fails for the user's reason:
   - Data or logic: a `node:test` case in `mobile/test/` (`npm test`, runs on the on-phone data layer).
   - UI behaviour: a flow `mobile/e2e/flows/NN-<slug>.ad`, run alone with
     `agent-device test <flow> --platform android --session medbuddy-e2e` (open `/--/dev-reset` first for empty data).
   - Pure visuals: the before screenshot is the check; name the exact defect.
3. **Fix the root cause once**, in the shared component/API/matcher, not per screen.
4. **Verify**: `npm test`, `npx tsc --noEmit`, `npx expo lint` clean; the check passes; repeat step 1's walk for
   `after.png` and look at both images yourself. Native changes need the dev build rebuilt.
5. **Report**: upload both screenshots to the issue in the user's Chrome (supritborkar16/MedBuddy), send them with
   `SendUserFile`, reply "Fixed: <one line>", what was verified and what wasn't. Close the issue only on the user's yes.
