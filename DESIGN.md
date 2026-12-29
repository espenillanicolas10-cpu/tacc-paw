---
name: TACC Worship & Services (PAW)
description: Calm, flat-layered dark charcoal control desk with Flame Torch accents for actions and live status across desktop and mobile.
colors:
  flame-orange: "#f15a24"
  flame-red: "#e52521"
  flame-amber: "#fbb03b"
  charcoal-ground: "#121214"
  charcoal-surface: "#1a1a1e"
  charcoal-muted: "#222228"
  charcoal-border: "#2b2b31"
  offwhite-ground: "#f4f4f6"
  pure-surface: "#ffffff"
  mist-muted: "#ebebf0"
  mist-border: "#d9d9e0"
  ink-muted-dark: "#a1a1aa"
  ink-muted-light: "#52525b"
  accent-text-dark: "#ff9870"
  accent-text-light: "#9e2f0a"
  amber-text-dark: "#ffd175"
  amber-text-light: "#8a4a00"
  danger-text-dark: "#f87171"
  danger-text-light: "#b91c1c"
  cue-sky-dark: "#7dd3fc"
  cue-sky-light: "#075985"
  cue-violet-dark: "#c4b5fd"
  cue-violet-light: "#5b21b6"
  cue-emerald-dark: "#6ee7b7"
  cue-emerald-light: "#065f46"
typography:
  display:
    fontFamily: "Montserrat, system-ui, -apple-system, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Montserrat, system-ui, -apple-system, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Montserrat, system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.375
    letterSpacing: "0em"
  body:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "0em"
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  2xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.flame-orange}"
    textColor: "{colors.charcoal-ground}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.flame-amber}"
    textColor: "{colors.charcoal-ground}"
  button-secondary:
    backgroundColor: "{colors.charcoal-surface}"
    textColor: "{colors.offwhite-ground}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "36px"
  button-destructive:
    backgroundColor: "{colors.danger-text-light}"
    textColor: "{colors.pure-surface}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "36px"
  input-field:
    backgroundColor: "{colors.charcoal-muted}"
    textColor: "{colors.offwhite-ground}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "36px"
  card-surface:
    backgroundColor: "{colors.charcoal-surface}"
    textColor: "{colors.offwhite-ground}"
    rounded: "{rounded.lg}"
    padding: "20px"
  nav-item-active:
    backgroundColor: "#3a241f"
    textColor: "{colors.accent-text-dark}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "40px"
---

# Design System: TACC Worship & Services (PAW)

## Overview

**Creative North Star: "The Sanctuary Control Desk"**

TACC Worship & Services (`PAW`) is modeled after a well-lit sanctuary production console: calm, flat-layered dark charcoal surfaces (`#121214` / `#1A1A1E`) recede so live run-of-show timestamps, worship keys, roster status, and team cues remain scannable from a dim tech booth or stage wing. A persistent Light Mode mirror (`#F4F4F6` / `#FFFFFF`) supports bright daytime office and sanctuary prep without losing contrast.

Warm Flame Torch accents (`#E52521`, `#F15A24`, `#FBB03B`) are drawn directly from `Brandsheet.jpeg` and `tacc Main LOGO.png` and reserved strictly for primary actions, active navigation, and meaningful state indicators. Decorative glow shadows, gradient headings, nested card boxes, and eyebrow kickers are intentionally rejected so the interface stays composed and task-first.

**Key Characteristics:**
- Dark-first flat tonal surfaces with a WCAG AA-compliant Light Mode counterpart.
- Strict Flame Torch accent restraint paired with dedicated dual-theme text tokens for `>= 4.5:1` contrast.
- Structural responsiveness: fixed desktop sidebar, slide-over task drawers, and 44px mobile touch controls with a bottom `"More"` sheet.
- Crisp geometric headings (`Montserrat`) over readable utilitarian copy (`Inter`) and tabular numeric timestamps.

## Colors

A restrained charcoal-and-offwhite neutral base with Flame Torch accents and semantic ministry-team hues.

### Primary
- **Flame Orange** (`#f15a24`): Primary action fills (with `#121214` dark ink for `5.7:1` contrast), active caret, and tinted selection grounds.
- **Flame Red** (`#e52521`): Brand flame mark highlight and gradient start (never used as raw small text on dark surfaces).
- **Flame Amber** (`#fbb03b`): Primary button hover fill, dark-mode focus outline, and warning/offline highlights.

### Secondary
- **Accent Text (Dark / Light)** (`#ff9870` / `#9e2f0a`): Accessible text for active nav items, Song badges, and Music cues (`>= 6.4:1` on tinted fills).
- **Amber Text (Dark / Light)** (`#ffd175` / `#8a4a00`): Accessible text for duration badges, Header tags, offline notices, and unsaved-draft callouts.
- **Danger Text (Dark / Light)** (`#f87171` / `#b91c1c`): Accessible text for Delete/Remove buttons, validation errors, and inline destructive confirmations.

### Tertiary
- **Cue Sky (Dark / Light)** (`#7dd3fc` / `#075985`): Production **Tech** cues and **Segment** step badges.
- **Cue Violet (Dark / Light)** (`#c4b5fd` / `#5b21b6`): Production **Presentor** cues.
- **Cue Emerald (Dark / Light)** (`#6ee7b7` / `#065f46`): **Ushering** cues and success confirmation notices.

### Neutral
- **Charcoal Ground / Surface / Muted / Border** (`#121214`, `#1a1a1e`, `#222228`, `#2b2b31`): Dark Mode architectural layers.
- **Off-White Ground / Pure Surface / Mist Muted / Mist Border** (`#f4f4f6`, `#ffffff`, `#ebebf0`, `#d9d9e0`): Light Mode architectural layers.
- **Muted Ink (Dark / Light)** (`#a1a1aa` / `#52525b`): Secondary descriptions, timestamps, and inactive navigation items.

### Named Rules
**The Dual-Mode AA Rule.** Never place raw brand orange (`#f15a24`), amber (`#fbb03b`), or red (`#e52521`) as small text on a surface. Always bind semantic text to `--tacc-accent-text`, `--tacc-amber-text`, `--tacc-danger-text`, or paired `dark:` colors verifying `>= 4.5:1` contrast in both Dark and Light Mode.

**The Accent-Means-Action Rule.** Reserve solid `#f15a24` fills for one primary action per viewport or drawer, and soft 15%–20% tints for active navigation and semantic badges.

## Typography

**Display Font:** `Montserrat` with system sans fallbacks (`system-ui, -apple-system, sans-serif`) for headings only—never inside form labels, buttons, or table cells. **Body & Label Font:** `Inter` with system fallbacks. **Tabular Data:** `.tabular-nums` (`font-variant-numeric: tabular-nums`) on all run-of-show timestamps, durations, and badge counts.

### Hierarchy
- **Display** (`700`, `1.875rem` / `30px` on `sm+`, `1.5rem` on mobile, line-height `1.2`, tracking `-0.025em`): Page `<h1>` titles (`Service Templates`).
- **Headline** (`700`, `1.125rem` / `18px`, line-height `1.35`, tracking `-0.01em`): Slide-over drawer titles and section modals.
- **Title** (`700`, `1rem` / `16px`, line-height `1.375`): Card `<h2>` titles.
- **Body** (`400`, `0.875rem` / `14px`, line-height `1.5`, max measure `65ch` / `max-w-xl`): Subtitles, descriptions (`text-pretty`), and notices. Mobile form inputs step up to `1rem` (`16px`) to prevent iOS Safari auto-zoom.
- **Label** (`600`, `0.75rem` / `12px`, line-height `1.33`): Minimum shipped text size for every badge, timestamp, cue pill, button, and form label.

### Named Rules
**The 12px Floor Rule.** Never ship UI text smaller than `12px` (`text-xs`). Avoid `text-[9px]`, `text-[10px]`, and `text-[11px]` across cards, badges, and navigation.

## Layout

Desktop uses a fixed `256px` left sidebar (`w-64`) with a fluid main region capped at `1024px` (`max-w-5xl`, `px-8 py-8`). Below `768px` (`md`), navigation switches to a sticky top utility bar (logo, compact demo switcher, theme toggle) plus a fixed bottom navigation bar (`Home`, `Services`, `Songs`, `Swaps`, `Team`, `More` slide-up sheet for `Templates`, `Alerts`, and `Auth Pages`).

- **Grid Rhythm:** Template and workflow card grids use `grid items-start gap-4 lg:grid-cols-2`, keeping cards spacious inside `max-w-5xl` and preventing cramped 3-column truncation.
- **Overflow Safety:** Every grid card carries `min-w-0 overflow-hidden` and every flex container holding `.truncate` text carries `min-w-0`.
- **Breakpoints:** `sm` (`640px`), `md` (`768px` — sidebar breakpoint), `lg` (`1024px` — 2-col cards), `xl` (`1280px`).

## Elevation & Depth

PAW relies on **flat tonal layering and crisp 1px borders** rather than drop shadows. Content rests directly on Ground (`#121214` / `#f4f4f6`), cards step up to Surface (`#1a1a1e` / `#ffffff`) with a full `1px` border, and inner lists/cue insets use Muted (`#222228` / `#ebebf0`) separated by hairline `divide-y` rules—no nested card frames.

**Shadow Vocabulary:**
- `overlay-drawer` (`0 25px 50px -12px rgba(0, 0, 0, 0.25)`): Reserved strictly for modal/slide-over overlays floating above a `60%` black scrim (`bg-black/60`).

### Named Rules
**The Flat-Inset Rule.** Inside a bordered card or drawer, divide rows with single-pixel `divide-y` hairlines or borderless muted tonal fills. Never nest bordered boxes three or four levels deep.

## Shapes

Consistent gently rounded geometry across desktop and mobile controls:
- **Small badges & inline pills** (`4px` / `rounded`): Step type tags, `PAW` mark, duration pills, cue letters.
- **Interactive controls** (`8px` / `rounded-lg`): Buttons, inputs, `<select>` fields, nav rows, and focus rings.
- **Cards & drawers** (`12px` / `rounded-xl`): Service template cards, notice banners, skeleton loaders.
- **Hero containers & mobile sheets** (`16px` / `rounded-2xl`): Top corners of the mobile `"More"` navigation sheet and auth/pending gates.
- **Status dots & unread counts** (`9999px` / `rounded-full`): Unread alert badge, active nav dot, `"View only"` pill.
- **Logo clear space:** Maintain `1x` padded container exclusion around `tacc Main LOGO.png` inside sidebar, mobile header, print header, and PWA icons.

## Components

- **Primary Button** (`Flame Orange` fill, `#121214` dark ink, `8px` radius, `min-h-11` mobile / `md:min-h-10` desktop): Hover shifts to `Flame Amber` (`#fbb03b`); disabled drops to `50%` opacity with `not-allowed` cursor.
- **Secondary / Outline Button** (`1px` neutral border, `8px` radius, `min-h-11` mobile / `md:min-h-9` desktop): Hover tints with muted surface; used for `Edit`, `Duplicate`, `View Cues`, and `Cancel`.
- **Destructive Button & Inline Two-Step Confirm** (`--tacc-danger-text` on light outline, escalating to solid `#b91c1c` white-text `Confirm Delete` beside an auto-focused `Cancel`): Never executes permanent deletion on a single click.
- **Form Input & Select** (`Muted` background, `1px` border, `8px` radius, `16px` mobile / `14px` desktop, `h-11` mobile / `md:h-9` desktop): Invalid state switches border to red with inline error text bound via `aria-invalid` and `aria-describedby`.
- **Service Template Card** (`Surface` background, `1px` border, `12px` radius, `20px` padding): Displays title, `text-pretty` description, start/duration pills, hairline-divided step list (capped at 6 with `"Show all"`), expandable `"View Cues"` disclosure, one-click `"Apply to Service"` inline picker, and role-gated footer actions.
- **Slide-Over Flow Builder Drawer** (`max-w-2xl` right-anchored dialog over `bg-black/60`): Sticky header with single close `×` button, dirty-discard banner, `sessionStorage` draft autosave, flat 2-row step editor with drag handle + `↑`/`↓`/`Duplicate`/`Remove` SVG controls, collapsed-by-default Team Cues inset, separate `+ Song / + Segment / + Header` strip, and sticky `Cancel` + `Save` footer.
- **Sidebar & Mobile Navigation** (`256px` desktop rail aligned flush at `px-3`; `44px` mobile bottom tabs + `"More"` sheet): Active route uses soft `15%` orange tint, accessible accent text, `aria-current="page"`, and flame dot indicator.

## Do's and Don'ts

### Do:
- **Do** use dual-mode semantic CSS variables (`--tacc-accent-text`, `--tacc-amber-text`, `--tacc-danger-text`) for all colored text so both Dark (`#121214`) and Light (`#f4f4f6`) modes exceed `4.5:1` contrast.
- **Do** enforce `min-h-11` (`44px`) touch targets and `16px` (`text-base md:text-sm`) input font sizes on mobile viewports.
- **Do** require confirmation before permanent destructive actions and guard dirty forms against accidental dismissal (`Esc`, backdrop click, tab close).
- **Do** keep Team Cues readable on touch, keyboard, and screen readers via explicit disclosure buttons (`aria-expanded`, `aria-controls`).
- **Do** use inline SVG icons (`15–18px`, uniform stroke weight) for UI actions and `.tabular-nums` for clocks, durations, and counts.

### Don't:
- **Don't** place eyebrow/kicker labels above page `<h1>` headings or use Unicode characters (`↑`, `↓`, `×`) as action icons.
- **Don't** ship text smaller than `12px` (`text-xs`) or hide essential metadata behind hover-only `title` tooltips.
- **Don't** nest bordered cards inside bordered cards inside bordered forms; prefer `divide-y` hairlines and flat muted insets.
- **Don't** use raw `#e52521` or `#fbb03b` as small body/button text directly on dark or white surfaces.
- **Don't** leave primary workflows unreachable from mobile navigation or flash empty states during async loading/error states.
