# MedBuddy — "Paper & Glass"

**Theme:** light (with a matching dark mode)
**Tagline:** a quiet paper room where only the warnings have colour.
**Built from:** Apple (structure) · Baba / callbaba.com (warmth) · Raycast (precision)
**Mockup:** `design/medbuddy-style.html`

MedBuddy looks like a native Apple app — grouped cards on a soft canvas, large bold titles, the system font, pill
buttons — but swaps Apple's cold grey and blue for cream paper and warm ink. Content is almost colourless: buttons and
selections are ink, and red, amber, green and gray only ever carry medical meaning. The tab bar is where the
personality lives: a frosted glass bar with glossy 3D icons. Source records are set in monospace so evidence looks
like evidence.

---

## Color Palette

### Brand

**Ink** — `#1F1A17`
Primary text and every action — primary buttons, selected chips, the active segmented control and progress — the warm
near-black that replaces Apple Blue as the single action colour.

**Cream Paper** — `#F5F3EC`
Screen canvas behind every card — the warm paper ground that makes white cards lift without heavy shadows; never
swapped for pure white.

### Semantic

**Alert Red** — `#C8322B`
Interaction found, major severity, missed doses, expired stock and destructive actions — red only ever means "look at
this now".

**Amber** — `#A35F00`
Duplicate ingredient, moderate severity, expiring soon, snoozed doses and "Similar" search matches — caution, not alarm.

**Sage Green** — `#2E7D4F`
No interaction found in checked sources, doses taken, adherence and the dose calendar — calm confirmation, never the
word "safe".

**Stone Gray** — `#7A746D`
Unable to assess, unverified products, skipped doses, minor severity and "Not yet clinically reviewed" tags.

Soft variants (pill and badge backgrounds): the same colour at 10–16 % opacity in light, 14–18 % in dark.

### Tab & journal tints

**Heart Red** — Gradient `#FFA191 → #F2513F → #C42E27`
Summary tab icon and its selected label (`#D9402F`) — a glossy 3D heart; decorative, so it stays out of content where
red means danger.

**Capsule White** — Gradient `#FFFFFF → #F1EEEA → #CFC9C2`
Medicines tab icon and the medicine-row badges — a white glossy capsule with an ink glyph.

**Shield Indigo** — Gradient `#6683FF → #2E46C6 → #19288A`
Safety tab icon, its selected label (`#2A42B8`) and doctor-visit events in the health journal.

**Calendar Taupe** — Gradient `#C9BEB6 → #948982`
Timeline tab icon, its selected label (`#857A73`) and pharmacy events in the health journal.

**Lab Plum** — `#8A4FB5`
Lab-report events in the health journal — the only purple, kept small.

### Neutrals

**White** — `#FFFFFF`
Cards, inputs, unselected chips and count tiles.

**Soft Ink** — `rgba(31,26,23,0.64)`
Secondary text — subtitles, field labels, timestamps and unselected tab labels.

**Faint Ink** — `rgba(31,26,23,0.34)`
Placeholders, chevrons, disabled text, empty counts and calendar labels.

**Paper Divider** — `rgba(31,26,23,0.10)`
Hairline row separators inside cards and the journal spine.

**Edge** — `rgba(31,26,23,0.07)`
Hairline outline around every card and input.

**Well** — `rgba(31,26,23,0.06)`
Tonal buttons, notices, the segmented-control track and empty calendar days.

**Linen** — `#EFEBE3`
Quiet neutral fills where a badge would be too loud.

**On Ink** — `#FAF9F1`
Text and icons on Ink buttons and selected chips.

### Dark mode

**Void** — `#0B0A09`
Dark canvas — near-black with a warm cast, never pure `#000`.

**Graphite** — `#161514`
Dark cards and inputs; elevation comes from a white 8 % edge, not shadow.

**Bone** — `#F4F1EC`
Primary dark-mode text (62 % and 32 % for secondary and faint).

**Mist** — `#E9E6E1`
Dark-mode actions — primary buttons and selected chips, with Graphite text.

**Dark semantics** — Alert Red `#FF6B5E` · Amber `#F2A541` · Sage `#5BCB8A` · Stone `#9A948E`
Brightened for contrast on Graphite. Tab labels in dark: Heart `#FF7A69`, Shield `#8EA2FF`, Taupe `#C9BEB6`.

### Glass

**Glass Fill** — `rgba(250,249,244,0.72)` (dark `rgba(22,21,20,0.62)`)
Floating tab bar and share-button backdrop, over a 30 px blur with 190 % saturation, top-lit with a white 55 % gradient.

**Glass Edge** — `rgba(255,255,255,0.70)` (dark `rgba(255,255,255,0.10)`)
Bright 1 px rim and top highlight on glass.

---

## Typography

**Family:** system UI — SF Pro on iOS, Roboto on Android (`-apple-system, "SF Pro Text", Inter, Roboto, sans-serif`).
**Mono:** `ui-monospace, Menlo, "Roboto Mono", monospace` — only for source records and dataset versions.
Display sizes are tracked tight (Baba-style); eyebrows are tracked open and uppercase. Numbers are tabular.

| Step | Size / line height | Weight | Tracking | Use |
|---|---|---|---|---|
| largeTitle | 34 / 40 | 700 | −0.6 px | Tab screen titles ("Summary") |
| title | 28 / 34 | 700 | −0.4 px | Product name, safety outcome |
| title2 | 20 / 26 | 700 | −0.2 px | Group labels ("Schedule", "Health journal") |
| stat | 34 / 40 | 700 | −0.6 px, tabular | Big numbers in cards |
| stat-sm | 22 / 28 | 700 | −0.3 px, tabular | Timeline stats row |
| headline | 17 / 22 | 600 | 0 | Button labels, emphasised rows |
| body | 17 / 23 | 400 | 0 | Row titles, inputs |
| callout | 15 / 21 | 400 | 0 | Subtitles, descriptions, notices |
| subhead | 15 / 20 | 600 | 0 | Chip labels, fact values, journal titles |
| footnote | 13 / 18 | 400–500 | 0 | Field labels, hints, journal body |
| caption | 12 / 16 | 500–600 | 0 | Pills, count labels, journal meta |
| eyebrow | 12 / 16 | 600 | +0.6 px, UPPERCASE | Card headers, dates, month headers |
| mono | 11 / 16 | 400 | +0.2 px | `DDINTER · DDInter-1234 · dataset 2024-06` |

---

## Spacing

- Base unit **4 px**. Density comfortable.
- Scale: **4, 8, 12, 16, 24, 32**.
- Screen padding 16 · gap between cards 8 · section gap 16 + group label · card padding 16 · row height ≥ 48.

## Border radius

| Element | Radius |
|---|---|
| Fact boxes, calendar days (4) | 8 px |
| Inputs, search bar | 10 px |
| Badges (square) | 11 px |
| Cards, notices, count tiles | 16 px |
| Floating glass tab bar | 30 px |
| Buttons, chips, pills, segmented control, round badges | 9999 px |

## Shadows & elevation

| Name | Value | Use |
|---|---|---|
| edge | `0 0 0 0.5px rgba(31,26,23,0.07)` | Every card and input (light and dark) |
| card | `0 2px 6px rgba(42,29,24,0.05)` | Cards in light mode only |
| float | `0 10px 24px rgba(42,29,24,0.16)` | Floating glass tab bar, share button |
| icon | `0 2.5px 4.4px rgba(42,29,24,0.28)` | 3D tab icons; badges use a coloured 8 px glow |

Dark mode uses the edge only — no shadows on black. Never stack heavy shadows on cards.

---

## Icons — one material, three sizes

### 1 · Tab icons (30 px, SVG on a 48 grid)

- **Selected:** glossy 3D object — radial gradient (light top-left → deep bottom-right), blurred white highlight on the
  upper-left, `icon` shadow. The label takes the tab's colour.
- **Unselected:** clear glass outline — faint dark rim (ink 16 %, 3.6 px), chrome stroke (`#FFFFFF → #D3D7DC →
  #9AA1A9 → #E9ECEF`, 2.4 px), thin white top highlight (0.8 px). Label in Soft Ink.

| Tab | Object | Gradient |
|---|---|---|
| Summary | Heart | Heart Red |
| Medicines | Capsule (two halves) | Capsule White |
| Safety | Shield | Shield Indigo |
| Timeline | Calendar with rings | Calendar Taupe body, `#F4F0EB → #DCD5CE` face |

### 2 · Badges (36 px square, radius 11 · 32 px round in the journal)

The same plastic-and-glass material, scaled down: a tile in the meaning or tint colour with a radial gradient
(colour + 55 % white at top-left → colour → colour + 28 % black), white glyph (stroke 2.1, 1 px drop shadow), top
shine (white 55 % → 0 over the top 42 %), inner bottom shadow and a soft coloured glow. Capsule White badges use an
ink glyph.

| Badge | Colour | Glyph (Lucide) | Badge | Colour | Glyph (Lucide) |
|---|---|---|---|---|---|
| Medicine | Capsule White | `pill` | Doctor visit | Shield Indigo | `stethoscope` |
| Interaction | Alert Red | `triangle-alert` | Lab report | Lab Plum | `flask-conical` |
| Duplicate | Amber | `layers` | Pharmacy | Calendar Taupe | `store` |
| Unable to assess | Stone Gray | `circle-help` | Started | Sage Green | `play` |
| No interaction found | Sage Green | `shield-check` | Finished | Stone Gray | `square` |
| Expiry | Amber | `calendar-clock` | Missed | Amber | `circle-alert` |
| Adherence | Sage Green | `chart-column` | Added · interaction | Alert Red | `plus` |
| Not listed | Stone Gray | `pen-line` | Past medicine | Stone Gray | `archive` |

### 3 · Inline glyphs (16–24 px line, stroke 1.75)

Only inside text and controls: dose status (`circle-check` taken · `circle-x` skipped · `alarm-clock` snoozed ·
`circle-alert` missed · `circle` not logged), card-header labels, `search`, `chevron-right`, `square-check`,
`paperclip`, `share`. Coloured by meaning, never filled. Line art is Lucide (lucide.dev, ISC licence).

---

## Components

- **Floating glass tab bar** — 70 px high, 14 px from the sides above the safe area, radius 30, top-lit glass fill +
  blur + glass edge + float shadow. Four tabs: 30 px tab icon over an 11 px / 600 label. Content scrolls underneath.
- **Large title header** — `largeTitle` on the canvas, optional eyebrow date below. Stack screens add a back link
  ("‹ Summary") and an optional tonal pill action on the right ("+ Event").
- **Group label** — `title2`, 16 px above, 2 px below the card it labels.
- **Card** — White, radius 16, padding 16, edge + card shadow, 8 px internal gap. Pressed: 75 % opacity.
- **Card header** — 16 px inline glyph (stroke 2) + `eyebrow` label in the card's meaning colour; optional `footnote`
  note on the right in Soft Ink.
- **Stat** — `stat` number + `subhead` unit in Soft Ink ("3 of 3 taken").
- **List row** — inside a card; optional badge, `body` title, `callout` subtitle, right slot, 18 px chevron in Faint
  Ink. Hairline divider between rows.
- **Primary button** — Ink fill, On Ink text, `headline`, pill, 50 px tall. One per screen.
- **Tonal button** — Well fill, Ink text. **Danger** — Well fill, Alert Red text. Disabled 35 % opacity.
- **Chip** — pill, 40 px tall (filters 32 px), `subhead`. Selected: Ink fill + On Ink text. Unselected: White + edge.
- **Status pill** — pill, `caption` 600, semantic colour on its soft fill ("Unverified", "12d left", "Similar").
- **Input / search bar** — White, radius 10, edge, 14 px horizontal padding, `body` text, `footnote` label above.
- **Segmented control** — Well track, pill; selected segment is White with `subhead` 600.
- **Notice / disclaimer** — Well fill, radius 16, `callout` in Soft Ink. Error tone: Alert Red on its soft fill.
- **Count tiles** (Safety) — three equal White cards: `stat` number in its semantic colour (Faint Ink when zero) +
  `caption` label.
- **Source line** — `mono`, Soft Ink, under every finding.

### Timeline (follows `design/medbuddy-concept.html`)

1. **Header** — back link "‹ Summary", tonal "+ Event" pill, large title "Timeline".
2. **Dose calendar card**
   - Stats row: Current streak · Doses taken (Sage Green %) · Doses a day, in `stat-sm` over `caption`.
   - GitHub-style grid: 16 weeks × 7 days, 13 px squares, radius 4, gap 3; weekday labels M/W/F and month labels in
     9 px Faint Ink. Five levels: Well (none), then Sage Green at 28 / 50 / 75 / 100 %. Future days are dashed
     outlines; today has a 1.5 px inset Ink ring; the selected day a 2 px Ink outline.
   - Legend "Fewer ▢▢▢▢▢ All taken", right-aligned.
   - Selected-day detail under a hairline: "Wed, 2 Dec · 4 of 5 taken", then each dose as time · medicine · status
     glyph.
3. **Health journal** — `title2` label, horizontally scrolling filter chips (All · Doctor · Medicines · Labs ·
   Pharmacy). Below, a vertical spine (2 px Paper Divider) with sticky-style `eyebrow` month headers; each event is a
   32 px round badge on the spine plus a card: meta line (date · place, `caption` 600 Soft Ink), title (`subhead`),
   body (`footnote`), optional key–value rows and a status pill. Long gaps show as a three-dot note ("5 months with
   no events").
4. **Share timeline with doctor** — primary pill floating 16 px above the tab bar, with a float shadow.

---

## Do

- Use Cream Paper as the canvas and White for cards.
- Use Ink for every action; keep one primary button per screen.
- Use semantic colour only for an outcome, severity, dose status or expiry state.
- Use the three outcome labels exactly: "Interaction found", "No interaction found in checked sources", "Unable to assess".
- Use the 3D/glossy material for tab icons and badges, and line glyphs only inline.
- Show the source record in mono under every finding.
- Keep touch targets at least 44 px.

## Don't

- Don't use blue for links, back arrows or header buttons (use Ink); Shield Indigo is only for the Safety tab and doctor visits.
- Don't use Heart Red or the other tints inside content, where red means danger.
- Don't say "safe", and don't celebrate "No interaction found" — it is Sage Green text or a pill, not a banner.
- Don't mix icon materials in one spot (no line icon where a badge belongs, no 3D object inside a card).
- Don't put cards or long content inside glass.
- Don't add heavy drop shadows to cards; elevation comes from the hairline edge.
- Don't use pure white as the screen background.

### Picker previews
Time and expiry pickers share one preview card: a translucent mood tint + emoji (time of day 🌅 ☀️ 🌇 🌙;
expiry month by India's seasons ❄️ 🌞 🌧️ 🍂). Decorative, pickers only; expiry status stays a green / amber / red pill.
