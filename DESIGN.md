---
name: Production Planner
description: A daily production planner, floor board and bench screens for a factory floor, drawn as a calm planning timeline.
colors:
  paper: "#f8fafc"
  sheet: "#ffffff"
  inset: "#f1f5f9"
  raised: "#ffffff"
  btn: "#eef2f6"
  btn-hover: "#e2e8f0"
  rule: "#e2e8f0"
  rule-strong: "#cbd5e1"
  ink: "#0f172a"
  ink-2: "#334155"
  muted: "#475569"
  faint: "#64748b"
  print: "#0f172a"
  print-2: "#1e293b"
  print-deep: "#020617"
  print-ink: "#ffffff"
  print-muted: "#cbd5e1"
  print-rule: "rgba(255, 255, 255, 0.2)"
  accent: "#4f46e5"
  accent-2: "#4338ca"
  accent-ink: "#3730a3"
  accent-soft: "#eef2ff"
  accent-line: "#c7d2fe"
  on-accent: "#ffffff"
  ok: "#15803d"
  ok-soft: "#dcfce7"
  amber: "#92400e"
  amber-soft: "#fef3c7"
  red: "#b91c1c"
  red-soft: "#fee2e2"
  violet: "#6d28d9"
  violet-soft: "#ede9fe"
  note: "#fef9c3"
  note-rule: "#eab308"
  note-ink: "#713f12"
  k-cage: "#64748b"
  k-sub: "#7c3aed"
  k-assembly: "#dc2626"
  k-testing: "#2563eb"
  k-hardware: "#15803d"
  k-packing: "#be185d"
  k-final: "#b45309"
  k-cage-soft: "#f1f5f9"
  k-sub-soft: "#ede9fe"
  k-assembly-soft: "#fee2e2"
  k-testing-soft: "#dbeafe"
  k-hardware-soft: "#dcfce7"
  k-packing-soft: "#fce7f3"
  k-final-soft: "#fef3c7"
  verizon: "#b91c1c"
  global: "#1d4ed8"
  scrim: "rgba(15, 23, 42, 0.4)"
typography:
  figure-hero:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "56px"
    fontWeight: 700
    lineHeight: 1
  bench-job:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "54px"
    fontWeight: 800
    lineHeight: 1.05
  figure-capacity:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "50px"
    fontWeight: 700
    lineHeight: 1
  bench-request:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "44px"
    fontWeight: 700
    lineHeight: 1.08
  bench-stat:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "40px"
    fontWeight: 700
    lineHeight: 1
  figure-lg:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.15
  figure:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: 1.1
  bench-title:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "28px"
    fontWeight: 700
  figure-sm:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.1
  headline:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "22px"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title-lg:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.2
  title-emphasis:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "19px"
    fontWeight: 800
  title:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "18px"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  card-title:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "17px"
    fontWeight: 800
    lineHeight: 1.2
  body-lg:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.4
  body:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  control:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1.2
  caption:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "13px"
    fontWeight: 600
  label:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "12px"
    fontWeight: 600
  micro:
    fontFamily: "Plus Jakarta Sans, Segoe UI, system-ui, -apple-system, sans-serif"
    fontSize: "11px"
    fontWeight: 700
rounded:
  mark: "2px"
  inner: "9px"
  radius: "10px"
  tray: "12px"
  radius-lg: "16px"
  plan-head: "24px"
  pill: "999px"
  round: "50%"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "22px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.control}"
    rounded: "{rounded.radius}"
    padding: "10px 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.accent-2}"
  button-secondary:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.radius}"
    padding: "10px 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.paper}"
  header-bar:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    padding: "0 8px"
  header-link:
    textColor: "{colors.ink-2}"
    typography: "{typography.control}"
    rounded: "{rounded.radius}"
    padding: "8px 10px"
    height: "36px"
  field:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.radius}"
    padding: "12px"
  card:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.radius-lg}"
    padding: "16px 18px 18px"
  tag:
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "3px 10px"
  live-pill:
    backgroundColor: "{colors.ok-soft}"
    textColor: "{colors.ok}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "3px 10px 3px 9px"
  crew-avatar:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.k-cage}"
    rounded: "{rounded.radius}"
    size: "40px"
  crew-avatar-bench:
    rounded: "{rounded.radius}"
    size: "46px"
  board-column:
    backgroundColor: "{colors.sheet}"
    rounded: "{rounded.radius-lg}"
    padding: "12px"
  status-note:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.radius}"
    padding: "10px 12px"
  dialog:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.radius-lg}"
    padding: "22px"
    width: "480px"
  segmented-tray:
    backgroundColor: "{colors.btn}"
    rounded: "{rounded.tray}"
    padding: "4px"
  segmented-tab:
    textColor: "{colors.muted}"
    typography: "{typography.control}"
    rounded: "{rounded.inner}"
    padding: "8px 12px"
    height: "40px"
  segmented-tab-selected:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
  skill-dot:
    rounded: "{rounded.round}"
    size: "24px"
  bench-action:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.radius}"
    padding: "16px"
    height: "72px"
  plan-box:
    rounded: "{rounded.tray}"
    padding: "10px 14px"
    height: "66px"
---

# Design System: Production Planner

## Overview

**Creative North Star: "The Planning Timeline"**

The day is laid out as a planning timeline: calm white sheets on a cool slate-white page, where the bench colours carry the work. Everything else stays quiet. Slate ink, light 1px rules and soft rounded corners hold the structure. One indigo accent marks actions, selection and focus. The pastel bench colours, taken from the team's own plan picture, tell you whose work a thing is at a glance. The user picked this look on 2026-12-10 (mockup #3 of 15, the Kanban/Gantt/Calendar timeline style). The direction was pinned by the user, so there was no concept roll. It replaces the old blueprint world of grid paper, condensed capitals and navy print colours, which is gone.

There are two densities. At the desk (Plan, Board, Summary, History, Lists, Setup) the screens are dense and precise, with tabular figures and compact controls. On the bench iPads they are glanceable at arm's length under bright light and used with gloves on, so type is very large and targets are big. Titles, labels and numbers carry the meaning. Nothing explains itself in prose.

Keep it simple. This is a first working system, and more can be added later.

**Key Characteristics:**
- Cool slate-white page, white sheets, 1px light rules, 10px and 16px corners, pills for tags.
- One typeface, Plus Jakarta Sans (400–800), in sentence case with tabular figures.
- One indigo accent for action, selection and focus. Bench colours mark whose work it is.
- Status is always a word, often in a pill, and never colour alone.
- Bench iPads use very large type and touch targets of 52–72px.
- The plan picture keeps the team's paper format, including its capitals.

## Colors

Slate neutrals, one indigo accent, and a family of pastel bench colours, each with a strong stroke and a soft fill. Token names are the custom properties in `public/css/blueprint.css`. That file name is legacy, but the system inside it is this one.

### Primary
- **Planning Indigo** (accent): primary buttons, the selected block tab, links, the caret, focus outlines and the header's logo tile. Hover and pressed use **Deep Indigo** (accent-2). **Indigo Wash** (accent-soft) is the focus ring on fields, the hover ring on clickable notes and the fill behind "in progress" and stock states. **Indigo Line** (accent-line) is the text selection colour.

### Neutral
- **Slate White** (paper): the page.
- **Sheet White** (sheet / raised): sheets, cards, columns, dialogs, fields and secondary buttons.
- **Cool Inset** (inset): headline wells, waiting and done rows, and hovered ghost links.
- **Button Slate** (btn / btn-hover): the segmented control tray and empty skill pips.
- **Hairline** (rule) and **Strong Hairline** (rule-strong): the 1px borders on sheets and on controls.
- **Slate Ink** (ink): text. **Ink 2** (ink-2) is secondary text, **Muted** (muted) is labels and captions, and **Faint** (faint) is placeholders and header labels.
- **Dark tile** (print family): reserved for figures that must stand out, with print-ink text on it.

### State
- **OK green** (ok / ok-soft): Live, "Hit target" and done.
- **Amber** (amber / amber-soft): help requests, delay notes and approval warnings.
- **Red** (red / red-soft): short, faulty, offline and errors.
- **Note yellow** (note / note-rule / note-ink): pinned notes on the board.
- **Scrim** (scrim): the slate-ink veil behind dialogs.

### Bench colour key
The strong colour is for strokes, dots, badge initials and the bench title tile. The soft colour is the pastel fill.

| Bench | Strong | Soft |
|---|---|---|
| Production Cage | k-cage (slate) | k-cage-soft |
| Sub Assembly | k-sub (violet) | k-sub-soft |
| Assembly | k-assembly (red) | k-assembly-soft |
| Testing | k-testing (blue) | k-testing-soft |
| Hardware Check | k-hardware (green) | k-hardware-soft |
| Packaging build-up | k-packing (pink) | k-packing-soft |
| Packing | k-final (amber) | k-final-soft |

Networks: Verizon (verizon, red) and Global (global, blue). The slugs are historical: `k-packing` is **Packaging build-up** and `k-final` is **Packing**.

### Named Rules
**The One Accent Rule.** Indigo means "act here" or "this is selected". Nothing decorative is indigo.

**The Bench Owns Its Colour Rule.** Each bench colour belongs to its bench and nothing else. A new surface uses the token, never a lookalike hue.

**The Word First Rule.** Status is never shown by colour alone. It is always a word ("Live", "Hit target", "Short", "Waiting"), often in a pill, and sometimes backed by a dashed or solid border.

## Typography

**Display Font:** Plus Jakarta Sans (with Segoe UI, system-ui, -apple-system, sans-serif)
**Body Font:** Plus Jakarta Sans
**Label Font:** Plus Jakarta Sans (`--font-label` is an alias of `--font`)

**Character:** This is one user-pinned geometric sans in weights 400, 500, 600, 700 and 800. Weight does the work that capitals and condensed faces did in the old world. It is set in sentence case with tabular figures throughout.

### Hierarchy
- **Bench display** (figure-hero, bench-job, figure-capacity, bench-request, bench-stat; 700–800, 40–56px): the job, the request and the key figure on the bench iPads, plus the big capacity and result numbers on the Plan page.
- **Figures** (figure-lg, figure, figure-sm; 700, 24–32px): stat tiles on Board, Summary and History, and job quantities.
- **Bench title** (700, 28px): the bench name in a tile filled with its bench colour.
- **Headline** (800, 22px): dialog titles, order cards and bench request buttons.
- **Title** (title-lg 20px, title-emphasis 19px, title 18px, card-title 17px; 700–800): the app name in the header, column heads and card heads.
- **Body** (400, 15px, line-height 1.45) and **Body large** (16px): page text, messages and every field. Fields are always 16px so iOS does not zoom.
- **Control** (700, 14px): buttons and tabs.
- **Caption / Label / Micro** (600–700, 13 / 12 / 11px): header labels, sub-lines, tags and skill counts.

### Named Rules
**The One Face Rule.** Plus Jakarta Sans is the only typeface. Hierarchy comes from size and weight (400–800), never from a second family.

**The Sentence Case Rule.** Use sentence case everywhere. The only exception is the plan picture (see Components).

## Layout

Pages run inside a centred column (Lists caps at 1120px) on the slate-white page, under a sticky white header bar. Work sits on white sheets separated by 12–18px gaps. Spacing follows 4 / 8 / 12 / 16 / 22px. The floor board is a five-column grid with 12px gaps that scrolls sideways on narrow screens. Bench screens are one screen on a sideways iPad: block tabs and request buttons along the top, the job on the left and the team on the right. The main breakpoint is 700px, where header cells wrap and lose their dividers. Two-panel layouts stack at 900px.

## Elevation & Depth

The system is flat. Depth comes from white sheets on a pale page with 1px hairlines. Shadows are rare and soft, and they mark something lifted: a dialog, the PIN sheet, the selected segment or a dragged card.

### Shadow Vocabulary
- **Sheet lift** (`0 1px 2px rgba(15, 23, 42, 0.06), 0 8px 20px -12px rgba(15, 23, 42, 0.18)`, `--shadow`): a raised sheet.
- **Dialog** (`0 1px 2px rgba(15, 23, 42, 0.06), 0 24px 48px -20px rgba(15, 23, 42, 0.35)`): floor dialogs.
- **Selected segment** (`0 1px 2px rgba(15, 23, 42, 0.1)`): the chosen Lists tab.
- **Hover ring** (`0 0 0 3px` accent-soft): clickable status notes.

### Named Rules
**The Flat Sheet Rule.** Sheets sit flat on a hairline. A shadow means the thing has lifted off the page.

## Shapes

Corners are soft and consistent. Controls, fields, notes and badges use 10px (`--radius`). Sheets, cards, board columns and dialogs use 16px (`--radius-lg`). Tags, the Live pill, board magnets and team heads are full pills (999px). The segmented control is a 12px tray with 9px segments inside it, and the header logo tile also uses 9px. Plan-picture boxes use 12px and its headline uses 24px. Tiny marks (skill pips, swatches, chart keys) use 2px. Dots and skill dots are circles. Borders are 1px all round. A 2px border is reserved for an "on" state and for the plan picture's boxes.

## Components

### Header bar
A white sticky bar with a 1px bottom hairline. On the left is the app name (title, 800) beside a 30px indigo logo tile drawn as an SVG. Then come labelled cells, each divided by a 1px hairline: a faint 12px label over a 16px/800 value, for example Date, Plan, Target and Connection. Actions sit on the right as 36px secondary buttons or borderless links that pick up an inset wash on hover. The primary header action is indigo. Below 700px, the cells wrap and lose their dividers.

### Buttons
- **Shape:** gently rounded (10px), at least 40px tall, 14px/700 text.
- **Primary:** indigo fill, white text, padding 10px 16px. Hover deepens to accent-2.
- **Secondary:** white fill, strong hairline border, ink text. Hover moves to the page tone with a slate-400 border.
- **Link:** a bare underlined 12px/600 word inside notes.
- **Disabled:** 50% opacity.
- **Focus:** 2px indigo outline, offset 2px.

### Inputs / Fields
- **Style:** white, 1px strong hairline, 10px corners, 16px text. Dialog fields have 12px padding.
- **Focus:** the border turns indigo with a 3px indigo-wash outline.

### Cards / Sheets
- **Corner style:** 16px. **Background:** white. **Border:** 1px hairline. **Internal padding:** 16–18px.
- **Labelled figures:** white tiles with a 13px muted label over an 800 value, in a wrapping strip with 12px gaps.

### Tags / Pills
A word in a full pill with a 1px currentColor border (12px/700, padding 3px 10px). The **Live** pill is green on a green wash with a dot, and turns red when offline. Message tags and board magnets follow the same pill form. An empty magnet is dashed.

### Crew badges
Initials in a 10px-rounded square: 40px on the Plan page, 46px on bench screens, and 28–32px for the small icons. The bench colour (`--k`) sets the initials and a 1px border, over a 9% tint of that colour on white. The badge takes its bench from a kind class (`kind-assembly`, `kind-sub`/`kind-subAssembly`, `kind-testing`, `kind-hardware`, `kind-packing`, `kind-finalPackaging`). Network badges take Verizon or Global.

### Floor board columns
Five white 16px columns (Cage, Assembly, Testing, Hardware, Packing). Each head has a 10px bench-colour dot before its 18px title. Each batch is a **status note**: a white 10px card with a 1px border and a status word in a small bordered label. In progress, it gets an indigo border and wash. Hit target is green. Short is red. Waiting uses the inset fill. Work carried over from an earlier day is dashed. **Pinned notes** are yellow with a yellow rule.

### Dialogs
A centred white sheet up to 480px wide, with 16px corners, 22px padding and the dialog shadow, over the slate scrim. The title is 22px. Labels are 15px/700 in ink-2 and sit above full-width 16px fields. Actions are right-aligned. Request dialogs lead with a 38px icon tile tinted in the request's state colour.

### Lists tab segmented control
A button-slate tray (12px corners, 4px padding) holding equal segments (9px corners, 40px tall, muted 14px text). On hover a segment gets a translucent white wash. The selected segment is white with ink text and the selected-segment shadow.

### Skill dots
Up to three 24px circles per skill with a 2px strong hairline ring. Filled dots and the hover ring take the skill's bench colour (Sub Assembly violet, Assembly red, Testing blue, Hardware Check green, Packaging build-up pink). The count is also given in text, so colour is never the only signal.

### Bench screens (iPad)
The bench title is white 28px text in a tile filled with its bench colour. Block tabs show the block name and its clock times, with the active block filled in bench colour and the current block marked "Now". Request buttons (Need help, Stock request, Report faulty) are at least 72px tall with 22px text and an icon, or 52px in the one-screen top bar. An open help request pulses amber, and the pulse stops under reduced motion. The job is set at 54px/800 with the per-unit count in bench colour. Team ticks are full-width rows.

### Plan picture (the exception)
The plan picture is the team's paper format redrawn: lanes by three blocks, with names under the boxes. It keeps that paper's capitals on the **activity heads, block heads and notes** headings (uppercase, tracked 0.03–0.08em). Everything else in it is sentence case. The headline sits in an inset well with a dashed 2px border and 24px corners. Each job is a 12px box with a 2px bench-colour stroke on its pastel fill. Unfilled time is a dashed slate box. The picture uses plain hex values rather than `color-mix()` so that the downloaded image renders correctly. Its strokes are the bright members of each bench ramp: Hardware #16a34a, Packaging build-up #db2777 and Packing #d97706.

## Do's and Don'ts

### Do:
- **Do** take every colour from the blueprint.css tokens, and use bench tokens only for their own bench.
- **Do** use Plus Jakarta Sans at 400–800, in sentence case, with tabular figures.
- **Do** use 10px corners for controls, 16px for sheets, and pills for tags.
- **Do** show every status as a word. Colour only supports it.
- **Do** give bench iPad targets at least 52px, and 72px for request buttons.
- **Do** keep the plan picture's capitals on its activity heads, block heads and notes, and only there.
- **Do** keep it simple. Add to the system only when a real screen needs it.

### Don't:
- **Don't** change the app's names, labels or wording in a restyle.
- **Don't** add instructional or helper text. Use titles, labels and numbers only.
- **Don't** use one-sided thick borders (side stripes) as accents.
- **Don't** show status by colour alone.
- **Don't** bring back the blueprint look: grid-paper backgrounds, condensed capitals or navy print colours.
- **Don't** add a second typeface or set UI text in capitals outside the plan picture.
