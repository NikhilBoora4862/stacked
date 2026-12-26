# Stacked design system

Round 5: a calm, neutral app. A soft off-white page with white-ish cards in
light mode, matte black in dark mode, hairline edges, one corner scale, one
typeface (Manrope), brand amber for the main action, and colour that
always means something: red for late, amber for busy weeks and the brand,
green for money that's still yours, and one colour per provider. Every
number in the Round 5 mockups comes from the built-in sample data on
Dec 1, 2026, and the app reproduces them (see the tests in `lib/__tests__/`),
with one change: Target's sample payments fall two days earlier than drawn
(Dec 10, not Dec 12), so that only two December weeks are busy weeks and the
calendar's shading still means something.

## Hard rules

These are the brief's words, kept as written:

- "No gradients of any kind. No purple. No serif fonts, no italic accent
  words in headings."
- "No pill-shaped buttons, no ALL-CAPS labels, no "A · B · C" middle-dot
  strings, no monospace text, no arrows appended to link text."

Lists of facts are joined with commas ("Afterpay, payment 2 of 4"), never a
middle dot. Two exceptions, both asked for: the footer's "Published … ·
Updated …" line, and one outside the app: an exported calendar
event's title is "Klarna · Nike $35.00", as asked for, because a calendar
row is short and has no other way to separate the provider from the store. Links say where they go in words ("See all", "Manage"), with no
trailing arrow.

**Circles, not pills.** A few things are true circles, as R5-Phone draws
them. Everything else takes a corner from the radius scale (see Shape), and
nothing is pill-shaped: the phone's search field and bottom nav, round in
the mockup, now use the scale too.

| Phone element | Shape |
|---|---|
| Bell (top left) | 48px circle |
| Settings gear (top right) | 48px circle, like the bell |
| Search field (top row) | 48px tall, 12px corners, like every field |
| Floating bottom nav | 72px tall, 24px corners, the surface at 95% with a backdrop blur; current tab 18px (24 minus the 6px padding) |
| Add a plan button | 60px circle |
| Store avatars and the Before payday icon chip in the phone dashboard | circles |
| Avatars inside progress rings, the late dot | circles (desktop too: a ring is round) |

Small decorative dots (provider swatches, the bell's red dot) are circles
everywhere. They are not buttons.

## Type

Manrope only, loaded with `next/font/google` (weights 400 to 800, Latin).
`html` sets `font-variant-numeric: tabular-nums`, so every amount lines up.
No other font is loaded on the site; the link-preview card bundles Manrope
WOFF files (see below).

| Use | Size and weight |
|---|---|
| Landing headline | 34px (46px from `md`), 800, −0.02em |
| Page title, phone | 22px, 700 |
| Page title, desktop top bar | 18px, 700 |
| Phone total owed | 36px, 800, −0.02em |
| Plan detail "Still to pay" | 34px, 800, −0.02em |
| Stat tile and paycheck amounts | 27px, 800, −0.02em |
| Card heading (`h2`) | 17px, 700 |
| Phone list rows | 17px, 700 (title and amount) |
| Desktop list rows | 15px, 600 (title and amount) |
| Body | 14 to 15px, 400 to 500 |
| Context lines, group headers | 13px, 500 to 600, muted |
| Tags ("Busy week", "Overdue"), ring captions | 12px, 600 |

Sentence case everywhere. No all-caps, no italics, no letter-spaced
labels (the 0.01em below is a fine adjustment, not spaced-out caps).

**Setting** (the base layer in `globals.css`, checked by
`lib/__tests__/type-layout.test.ts`):

| Rule | Value |
|---|---|
| Figures | `tabular-nums` on `html`, so every amount, date and count lines up |
| Body line height | 1.5 |
| Headings (`h1` to `h4`) | line height 1.2, −0.01em, `text-wrap: balance`. The big figures and headlines (27px and up) set −0.02em themselves |
| Small labels (13px and under) | +0.01em. A `tracking-*` class still wins |
| Running text (`p`, `li`, `dd`, `figcaption`, `blockquote`) | `text-wrap: pretty` |
| Paragraph measure | at most 65ch |

**Icons in buttons** are blocks that never shrink, so the line box can't
push them off centre. Glyphs that carry their weight on one side are
nudged 0.06em towards their point when they sit alone in a button:
`icon-optical-left` and `icon-optical-right` (the calendar's month arrows),
`icon-optical-down`. Icons beside a label need no nudge.

## Colour

Tokens live in `app/globals.css` as CSS variables and are exposed to
Tailwind through `@theme inline` (`bg-surface`, `text-muted`,
`border-line`...). Contrast figures are WCAG ratios against the background
named.

**Light and dark.** The dark tokens apply under `<html data-theme="dark">`
(Tailwind's `dark:` variant follows the same attribute). The choice is
System (the default, following `prefers-color-scheme` live), Light or Dark,
saved in localStorage under **`stacked:theme`** (System removes the key; a
missing or unknown value means System; storage errors are caught).
`THEME_SCRIPT` in `lib/theme.ts` runs inline in the document head, before
first paint, and sets `data-theme`, `color-scheme` and the browser toolbar
colour, so a saved theme never flashes the other one. Settings and the
command palette (Theme: System / Light / Dark) change it.

### Core

Dark mode is matte black: a near-black page and each raised layer (sidebar,
cards, fills, the current item) a small, neutral step lighter, never blue.
Light mode is a soft off-white: a warm-neutral page with white-ish cards and
warm greys. Amber is the only accent in both.

| Token | Light | Dark | Use |
|---|---|---|---|
| `page` | #F6F5F2 | #0A0A0B | Page background |
| `sidebar` | #FBFAF8 | #0E0E10 | Desktop sidebar |
| `surface` | #FEFEFC | #131315 | Cards, inputs |
| `surface-2` | #EFEDE8 | #1B1B1E | Quiet fills, chips, the phone nav's current tab |
| `active` | #E8E6E0 | #232327 | Current sidebar item, ring track (desktop) |
| `line` | #E6E3DC | #242427 | Card edges, dividers |
| `line-2` | #D4D0C7 | #323237 | Outline buttons |
| `input-line` | #8A857B | #6E6E76 | Form-field edges: 3.6:1 / 3.7:1 on a card |
| `ink` | #1B1A17 | #EDEDEE | Text: 17.2:1 / 15.9:1 on a card |
| `muted` | #5F5B53 | #9D9DA5 | Secondary text: 6.7:1 / 6.9:1 on a card, 6.2:1 / 7.4:1 on the page, 5.8:1 / 6.4:1 on surface-2 |
| `nav` | #3E3B35 | #C4C4CA | Sidebar links |
| `amber` | #F59E0B | #D6931F | Primary button, logo top bar, today in the calendar (softer in dark mode) |
| `amber-hover` | #E4930A | #C7891D | The primary button hovered or pressed (amber with 7% black): on-amber 7.5:1 / 6.2:1 |
| `on-amber` | #1A1206 | #1A1206 | Text on amber: 8.6:1 light, 7.1:1 dark |
| `amber-text` | #B45309 | #F5A524 | Amber text and links: 5.0:1 / 9.1:1 on a card, 4.6:1 / 9.7:1 on the page |
| `amber-text-strong` | #A14A08 | #F5A524 | Amber text on a tinted fill: 5.3:1 on amber-bg, 5.1:1 on surface-2 (light) |
| `amber-bg` | #FDEFD2 | #2E2209 | Busy-week tags and calendar bands, amber chips |
| `paid` / `on-paid` | #0B7A55 / #FFFFFF | #34C38F / #0B1F17 | A payment just marked paid, a paid-off plan (5.3:1 light, 7.7:1 dark) |
| `red` | #C62D2D | #FF6B6B | Overdue text and amounts: 5.5:1 / 6.7:1 on a card, 4.6:1 / 6.0:1 on red-bg |
| `red-bg` | #FCE7E5 | #2E1718 | "Overdue" tags, red chips |
| `green` | #0E8A5F | #34C38F | Icons and graphics only (4.3:1 on a light card is short of text contrast) |
| `green-bg` | #DDF3E8 | #10291F | Green chips |
| `badge` | #D93036 | #D93036 | The overdue count (white text 4.7:1) and red dots |

**Shadows and scrims** are tokens too, so nothing writes a colour by hand.
Light-mode shadows are warm, like the page (`rgba(40,32,20,…)`); dark mode
drops card shadows and uses plain black for things that float.

**Blur, in two places only.** The phone's floating bottom nav is the surface
at 95% with a backdrop blur (`bg-surface/95 backdrop-blur`), so what scrolls
under it stays out of the way. The scrims behind the confirm dialogs and the
command palette add a light blur (`backdrop-blur-xs`, where the browser has
`backdrop-filter`). Nothing else is blurred: not cards, popovers, toasts,
text, or the bottom sheet's scrim.

| Token | Use |
|---|---|
| `card-shadow` | Cards and stat tiles: `0 1px 2px` at 4% and `0 1px 3px` at 6% in light mode, none in dark |
| `lift-shadow` | A lifted card on hover or focus (none in dark) |
| `pop-shadow` (`shadow-pop`) | Popovers and the command palette |
| `sheet-shadow` (`shadow-sheet`) | The bottom sheet |
| `float-shadow` (`shadow-float`) | Toasts, the phone nav, the + button (neutral, never amber) |
| `scrim` (`bg-scrim`) | Behind dialogs and sheets: ink at 32% light, black at 60% dark; blurred behind dialogs and the palette, not the bottom sheet |

**Checked by a test.** `lib/__tests__/colors.test.ts` reads these values
from `globals.css` and checks WCAG AA in both themes: ink, muted, nav, amber
text, red, paid, avatar letters and the hero card's text on every background
they sit on, including the hover and pressed fills (`active`, `amber-hover`)
(4.5:1); field edges, the focus outline on every layer, green, the badge and
every provider swatch as graphics (3:1); the order of the layers; that the
paycheck green and the provider colours are the ones above, with no sage or
warm off-white token; and that the toolbar colour and the link-preview card
match.

**Additions to the brief, and why.** `amber-text-strong` exists because
#B45309 on an amber tint is just under 4.5:1. `input-line` keeps form
fields at a 3:1 boundary (line-2 is 1.5:1). The badge is darker than the
mockup's #E5484D, which only gives white text 3.9:1.

### The phone total card

A warm charcoal card in light mode, a normal card with a hairline in dark
mode.

| Token | Light | Dark |
|---|---|---|
| `hero` | #1C1B19 | #131315 |
| `hero-border` | transparent | #242427 |
| `hero-ink` | #FFFFFF | #FFFFFF |
| `hero-muted` | #AEAAA2 (7.4:1) | same (8.0:1) |
| `hero-soft` | #CFCBC3 | same |
| `hero-chip` | #2F2D2A | #232327 |
| `hero-amber` | #FFC65C (11.1:1) | same (11.9:1) |

### Providers

Each provider has a swatch colour (rings, flow-chart nodes, calendar dots)
and a tinted pair for its store avatars. Colour is only a hint: the
provider's name is always written or announced beside it. Sezzle and Other
were not in the mockups; they follow the same pattern.

| Provider | Swatch light / dark | Avatar light (bg / letter) | Avatar dark (bg / letter) |
|---|---|---|---|
| Affirm | #2563EB / #5B8DEF | #E3ECFD / #1D4ED8 | #1B2B4D / #A9C3FA |
| Zip | #64748B / #94A3B8 | #EEF1F5 / #475569 | #2A2F37 / #CBD5E1 |
| Afterpay | #4D7C0F / #B5E06A | #EAF5D3 / #3F660C | #2F3F17 / #CDEB94 |
| Klarna | #E8609A / #FF9BBF | #FFE3EC / #A8255A | #4A2434 / #FFC2D6 |
| PayPal Pay in 4 | #1E3A8A / #A9C6F7 | #E3E9F7 / #1E3A8A | #1B2440 / #BFD2F7 |
| Sezzle | #0E7490 / #5FC4D8 | #DBF2F7 / #0B5F75 | #133A44 / #9BE3F2 |
| Other | #8B6F55 / #C2AA92 | #F1ECE7 / #6B5340 | #3A3029 / #E3D2C1 |

### Paycheck flow chart

| Token | Light | Dark |
|---|---|---|
| `flow-income` (paychecks, kept) | #12A372 | #34C38F |
| `flow-bnpl` (Buy Now, Pay Later) | #E08A00 | #F5A524 |
| `flow-loans` (Loans & bills, loan rings and calendar squares) | #7D3A46 | #A05C68 |
| `flow-mix` (ribbon strength) | 26% | 32% |
| `flow-mix-loans` (the Loans & bills ribbon) | 18% | 26% |

No two of the chart's nodes or providers may look alike: a test measures
every pair (OKLab) in both themes. Afterpay is lime for that reason; its
older mint was nearly the paycheck green.

Ribbons and nodes are parts of a figure, not controls: each is focusable
so a keyboard reads its name and amount, and a tap or hover highlights it.
The same figures are written in the labels beside the chart, so the touch
audit (`check:layout --audit`) doesn't hold them to 44px. The labels are
plain text (`pointer-events: none`): a tap on one does nothing, and the
audit fails if a chart label ever takes a tap again.

Commitment bars on the Paycheck page are split by provider, in provider
colours, each segment a share of take-home pay (an over-committed check
fills the bar). From 50% the percentage turns amber (`amber-text`) with a
"50% or more" note, and a thin ink line marks half of take-home on the bar;
at 100% and over the percentage is red and "Left" becomes "Short". With any
loan or bill stored, the percentage says "to BNPL", a "Loans & bills" amount
joins the figures (two rows of two), and "Left" takes it off with the
dashboard tile's own function (`checksLeft`). The percentage and the bar stay
BNPL only.

## Shape

**One radius scale**, five steps, set once in `globals.css` (`@theme`) and
used everywhere through Tailwind's `rounded-*`. `rounded-full` is only for
true circles. `lib/__tests__/radius.test.ts` fails on any other radius.

| Step | Radius | Used for |
|---|---|---|
| `rounded-sm` | 4px | Hairlines: progress and commitment bars, an inline link's focus ring |
| `rounded-md` | 8px | Tags and badges, keys (`kbd`), tooltips, small buttons (Mark paid, Exit), the calendar's date chip, sidebar items |
| `rounded-lg` | 12px | Buttons, inputs, selects, textareas, the search field, icon chips, store avatars (38px), list rows, calendar days, info notes, plan rings' hover area, segmented controls |
| `rounded-xl` | 16px | Cards (the `surface` utility), stat tiles, the phone total card, popovers, dialogs, the command palette, toasts |
| `rounded-2xl` | 24px | The bottom sheet, the phone bottom nav, the phone sample-data bar, the landing page's preview frame |

**Concentric corners.** When one rounded thing sits close inside another,
the inner corner is the outer radius minus the padding between them, so the
two curves share a centre. It's written against the scale's variable, never
a new number: `rounded-[calc(var(--radius-2xl)-6px)]`. Where the padding is
as big as the outer radius or bigger, the inner element simply takes its
own step from the scale.

| Outer | Padding | Inner |
|---|---|---|
| Phone bottom nav, 24px | 6px | Current-tab highlight and tabs, 18px |
| Segmented control, 12px | 2px | Highlight and options, 10px |
| Command palette, 16px | 6px + 1px edge | Result rows, 9px |
| Toast, 16px | 8px | Undo and Dismiss, 8px |
| Sample-data pill, 12px | 4px | Exit, 8px |
| Phone sample-data bar, 24px | 12px | Exit sample data, 12px |
| Landing preview frame, 24px | 8px | Stat tiles and the flow card, 16px |
| Switch, 8px | about 1px | Thumb, 7px |

**Squircles, as an enhancement.** Inside `@supports (corner-shape:
squircle)` (Chrome 139 and later), every element with a `rounded-*` step
gets `corner-shape: squircle`, and the scale steps up about 1.4 times (6,
11, 16, 22 and 32px) because a squircle with the same radius reads
tighter. The nested `calc()` corners follow the variables, so they stay
concentric. Safari and Firefox don't support `corner-shape` yet and keep
plain `border-radius`, which is the baseline the scale above describes.
Circles stay circles.

Buttons: 38px tall (`h-[38px]`, 13px side padding) from `lg`; actions on
phone pages are 44px (`h-11`). Primary is amber with `on-amber` text
(`amber-hover` while hovered or pressed); outline is a line-2 edge on the
card colour.

**Touch targets.** On a coarse pointer, at any width (an iPad in landscape
gets the desktop layout), every link, button, tab, option and field is at
least 44px each way: `min-block-size` and `min-inline-size` in the base
layer, so the 38px desktop sizes stay where a mouse is the pointer.
Things that hold a control grow with it (`pointer-coarse:`), like the
sample-data pill (46px, Exit 44px with a concentric 11px corner). Switches
keep their own 46px hit band. The one exception is the paycheck flow
chart: its ribbons and provider labels are tap-to-highlight extras, as
close together as the money they draw, and the same figures are in its
text summary and the plan list. `check:layout --audit` measures phones and
a 1180px touch tablet.

**Safe areas.** The viewport is `viewport-fit=cover`, so
`env(safe-area-inset-*)` is real: the phone header and the desktop header
pad by the top inset, the sidebar by the top and bottom, the bottom nav,
the + button, toasts and the bottom sheet by the bottom, the command
palette sits below the top inset, and the body pads left and right (a
phone in landscape keeps content out of the notch).

**No layout shift** (CLS 0 on every route measured, phone, desktop and
touch tablet, both themes, empty and with sample data). The loading state
is a skeleton the shape of the page; `main` is at least a screen tall, so
the footer starts below the fold and can't jump into view; the top bar's
placeholders are the exact box of what replaces them (the month link is a
fixed 164px, wide enough for "September 2026"); and a head script marks
`<html data-sample>` before first paint, so the bar keeps the sample-data
pill's place before the pill loads. There are no raster images in the app;
every SVG has its size set.

Icons are 1.8px-stroke line icons: `components/icons.tsx` (paths from the
mockups) and lucide with `strokeWidth={1.8}`. Icons in the 34px chips are
18px at a 2px stroke, as drawn.

## Motion

Motion only answers something the user did or a change in their data:
never on page load, never on scroll. No glows, pulses or sparkles. (The
Paycheck page's bars used to slide in on every open; they now move only
when the split changes.)

- **One curve:** `cubic-bezier(.2,.8,.2,1)` (`--motion-ease`, Tailwind
  `ease-motion`, `easeMotion` in `lib/motion.ts` for JavaScript). Tailwind's
  own default (`--default-transition-timing-function`) is set to the same
  curve, so a `transition-*` class without `ease-motion` can't fall back to
  another one; the stylesheet holds no other `cubic-bezier`.
- **Durations:** `--motion-fast` 200ms (hovers, presses), `--motion-base`
  320ms (indicators, sheets, text morph, the plan card wipe),
  `--motion-slow` 600ms (count-up, bars), `--motion-slower` 700ms (rings, a
  signature letter), `--motion-medium` 450ms (the extra payment summary
  easing as you type, the renewals stack). No new tokens. `--motion-stagger` 90ms
  between staggered items; `--motion-stagger-tight` 35ms between list rows
  (the plans list on a filter change, at most 8 steps: `staggerStep`).
  Staggers only ever answer a user action, never a page load.
- **Heights** open by grid rows (`0fr` to `1fr`), never a measured height:
  the extra payment preview, Show schedule on plan cards, Payment details.
- **Hover needs a hover:** every hover effect sits inside
  `@media (hover: hover)` (Tailwind's `hover:` already does), so a tap on a
  phone never leaves one stuck; phones get press feedback only.
  `npm run check:layout` fails on a `:hover` style outside that query.
- **Shared pieces** (classes in `globals.css`, "Shared motion pieces";
  components use these, never a one-off effect):
  - `press`: buttons, chips, icon buttons, nav items and calendar days
    shrink to 97% while pressed (`--motion-fast`); colours ease on hover.
    `buttonVariants` and `RowButton` include it.
  - `link-draw`: text links draw a 1.5px underline left to right on hover
    and keyboard focus (`--motion-base`). `link-draw-rest` keeps a faint
    resting underline on links in running text; `link-draw-host` on a
    taller (44px) link draws the line under its text.
  - `Tip` (`components/tip.tsx`) in a `tip-host`: an icon button's name
    fades in after `--motion-fast` on hover or focus, growing from 96% out
    of its trigger: its `transform-origin` is the edge and point nearest
    the button (from `data-side` and `data-align`), and it slides 4px away
    from it. Popovers and the store suggestions do the same from Base UI's
    `--transform-origin`. It's aria-hidden; the button's own label is what's
    announced. `turn` in a
    `turn-host`: the plus turns 90° on hover.
  - `lift`: plan cards, stat tiles and plan rings rise 3px with a stronger
    edge and shadow (`--lift-shadow`) on hover or keyboard focus, and
    shrink to 98% while pressed; `lift-nudge` would move an arrow 3px right
    (there are none: no arrows on link text). `lift-row` is the same for a
    list row: a fill instead of a rise (Coming up on desktop).
  - `Glide` (`components/glide.tsx`): the one highlight behind the current
    item of the sidebar, the bottom nav, the plan tabs and segmented
    controls. Placed by translate (and scale for the underline), it glides
    on `--motion-base` and is simply in place on load. The bottom nav's
    icon pops once (`nav-pop`, 80% to 100%, no overshoot) when its tab is
    chosen.
  - `field`: inputs, selects, textareas, the search field and switches
    grow their 3px focus ring over `--motion-fast`. The search field's
    clear button pops in (`pop-in`) once there's text.
  - Switches slide their thumb (`--motion-fast`); the paid check draws on
    (`DrawCheck`). The app has no checkboxes.
  - `dialog-backdrop` and `dialog-popup`: dialogs (confirm, keyboard
    shortcuts, the calendar's day popover) scale up from 95% as the page
    dims, and close in reverse; the command palette (`palette-popup`) from
    96%, and its results fade in between searches (`swap-in`). Bottom
    sheets (`BottomSheet`, the Add plan sheet) slide up from the bottom.
  - `row-host` and `row-reveal`: with a mouse, a row's More button waits
    8px to the side, faded, and slides in on hover or focus-within; touch
    screens always show it. `PresenceList` (`lib/presence.ts`,
    `components/presence-list.tsx`) keeps a removed row for
    `--motion-medium` so its `Collapse` closes its height (a paid row
    leaving Coming up, and its group if it empties).
  - Page transitions (`components/page-transitions.tsx`): route changes
    use the View Transitions API. `<main>` and the footer fade and slide
    16px out while the new page slides in from the side you're moving
    toward (`--motion-base`): forward from the right, back from the left.
    Forward is into a page below (a plan) or down the sidebar's order;
    back is the reverse, and the browser's back and forward buttons follow
    this tab's history (`HistoryTrail` in `lib/view-transition.ts`). The
    shell doesn't move. Without the API, with reduced motion, on
    Cmd/Ctrl/Shift-click, a middle click, another site or a file, it's an
    ordinary navigation. Links are caught in one place;
    `navigateWithTransition` does the same for the command palette and
    saved forms.
  - **Componentry ports** (`components/ui/`, MIT, componentry.dev). Each
    was installed with `npx shadcn@latest add @componentry/<name>`, then
    rewritten to our curve, tokens, radius scale and reduced-motion
    handling, with no gradient, glow, auto-play or Framer Motion:
    - `TextMorph` (`Money morph`, `MorphingText`): when a value changes,
      the old text fades and lifts slightly as the new one fades up into
      the same place (`--motion-base`), with no blur. No timer: the original
      cycled words on its own. Used on the headline totals (Total owed on
      the tile and the phone card, Left from Friday's check, the phone's
      "$811.52 left", the subscriptions monthly total) and on short values
      that change in place (a plan card's amount left, a subscription's
      price, renewal line and price change, "Last backup").
    - `OrbitCardStack`: the next five renewals on Subscriptions as a small
      stack that fans along an arc. With a mouse it opens on hover; by
      keyboard on focus (arrows move, Esc closes); on a phone on a tap,
      and a tap outside closes it. The spread is worked out from the width
      it has, so it never overflows. `--motion-medium`. Each card is a
      list item with its full text as its name.
    - `HoverTransition`: one variant, the wipe. On a plan card, "2 of 4
      paid" wipes over to "Last payment Dec 19" from the left
      (`--motion-base`, clip-path), on hover or keyboard focus, only with
      a fine pointer that hovers. Pure CSS (`.hover-wipe`); the same
      words are in the card for screen readers.
    - `Signature`: "Nikhil Boora" on About, drawn letter by letter
      (`--motion-slower` a letter, `--motion-stagger` apart) when About is
      opened from another page; on a load or refresh it's simply there,
      and it never repeats while showing. The letters are pre-built
      outlines from Allura (OFL), so no font is fetched.
  - **Bars on a data change:** a paycheck bar's segments ease to their new
    widths (`--motion-slow`) and the half-pay mark slides with them; a
    provider new to the bar grows in from nothing. On load they're simply
    there (`.bar-segment`, `@starting-style` once the bar is ready).
  - **Subscription screens** use the same pieces: tiles and cards `lift`;
    buttons `press`; sheets are `BottomSheet`; a logged price change opens
    its line with `Collapse`; a deleted card fades out (`PresenceList`)
    before the grid closes up; a trial leaving the dashboard card
    collapses its row; the empty lines (no renewals, no trials) fade up
    once when they empty while showing; Mark cancelled and Log price
    change morph the card's text.
  - Earlier pieces, unchanged: `DrawCheck` and `PaidOffMark` (a check or
    ring drawing on), `CrossFade` (fade or slide between two values),
    `useShake` (one shake on a bad value, always with error text),
    `CountBadge` (bumps on a change), `useIndicator` (measures the tab
    under the underline), `Disclosure`, `Collapse`, `HoldToDelete`,
    `useSaveProgress` (thin amber bar, then "Saved") and toasts (slide 16px
    and fade).
- **Opening a plan** from a plan card or a ring (`PlanLink`): the store
  avatar and the amount move into place on the plan page with the View
  Transitions API, at `--motion-base` on the shared curve, while the rest
  of the page slides in as on any forward route change. Without the API, with reduced motion, or on a click that
  opens a new tab, it's an ordinary navigation.
- **Changing month** in the calendar: Next and Previous slide the grid
  16px the way you pressed as it fades in (`--motion-base`); Today, links
  and the back button only fade it. Web Animations on the grid's wrapper,
  so the grid keeps its focus.
- **Settings:** opening it from another page (the sidebar, the phone
  gear) turns the gear 90° (`--motion-slow`; it turns back when you leave);
  the page slides in, or where there's no page transition, its content
  fades up 8px (`--motion-base`). Neither moves on a load
  or refresh: the gear's turn is a transition, and `RouteMemory`
  (`components/route-memory.tsx`) tells a navigation from a load.
- **Theme change:** background, text, border and SVG colours cross-fade
  over `--motion-base` while `html.theme-fade` is on (added by
  `setThemePreference` for that long). The theme applied at page load
  never animates.
- **Exiting sample data:** the top-bar pill collapses its width as it
  fades (`--motion-medium`) and the month slides over into its space; the
  phone's bar and the Settings button collapse their height. Then the
  page reloads. `Collapse` (`components/collapse.tsx`) does both, by grid
  columns or rows `0fr` to `1fr`.
- **Overdue cleared:** marking the last overdue payment paid counts the
  Overdue tile down to $0.00 while its red fades to ink, both over
  `--motion-slow`; Undo runs it back.
- **Hold to delete** fills over 1 second, linearly, because it shows time
  held; letting go drains it on the shared curve. Enter opens the confirm
  step instead.
- **Meaning never rides on motion alone:** every motion that says something
  also has text, an icon, or an aria-live message.
- **Reduced motion:** the `prefers-reduced-motion` block in `globals.css`
  zeroes every token, duration and delay, and the shared pieces keep their
  end state without moving: no press shrink, rise, slide, turn, scale or
  pop; the stronger edge, tooltips, underlines and revealed actions simply
  appear. Route changes are ordinary navigations. JavaScript reads its
  durations from the tokens (`motionDuration()`), so it stops too.
  `lib/__tests__/reduced-motion.test.ts` checks the button, dialog and
  page-transition pieces.
- **Leave still:** paragraphs, headings and the landing page's text never
  animate. No scroll reveals, no page-load staggers, nothing that loops,
  floats or moves by itself. Money numbers move only when the data
  changes (morph, count-up), never on load.
- **Undo:** every status change and every destructive action shows a toast
  with Undo for 5 seconds (Ctrl/Cmd+Z works while it's up).
- **Interruptible:** everything that moves is a CSS transition, never a
  keyframe sequence that has to finish. Entrances and exits start from
  `@starting-style` (`enter-up`, `enter-pop`, `enter-fade`, `enter-rise`,
  `leave-fade`, `leave-rise`, `roll-up`, `roll-down`, `settle-bump`,
  `ring-out`, `pop-in`, `swap-in`, `nav-pop`, the signature strokes and
  Text Morph), so a change that lands mid-way carries on from where things
  are. Two exceptions: the shake on a bad value (a wiggle can't be one
  transition) stops the moment you type, and route changes are View
  Transitions, which the browser runs and a new navigation skips.
  `lib/__tests__/reduced-motion.test.ts` fails on any other `@keyframes`.
- **Optimistic:** marking a payment paid, missed or not paid, adding a
  plan, deleting one, and each Undo show on screen first; the write follows
  (`lib/optimistic.ts`, `lib/optimistic-store.ts`, laid over every read by
  `usePlans` and `usePlan`). A failed write rolls the screen back and says
  so ("Couldn't save"), with no Undo toast. A plan page being deleted keeps
  showing the plan while it navigates away, never "plan not found".
- **Affordance:** everything you can press has a visible hover (devices
  with hover only), a focus ring and a pressed state. Pressed is `press`
  (97%), `lift` (98%) or, for anything else, a dim to 70% while held (a
  base-layer fallback). Fields darken their edge to `muted` under a
  pointer; a field's pressed state is its focus. The flow chart and the
  subscription stack react to hover in script (`data-hover="js"`).
- **Focus rings:** 2px `amber-text`, on every Tab stop. Fields grow a 3px
  ring; flow chart ribbons and nodes take an amber stroke; a card with a
  stretched link rings the card. Tailwind v4's `outline-none` sets the
  outline style to none for every later outline class, so an element with
  `outline-none` and `focus-visible:outline-2` also needs
  `focus-visible:outline-solid` (`lib/__tests__/focus-ring.test.ts`). The
  date field's calendar button is its own Tab stop; the browser draws that
  ring, recoloured amber.

## Trend charts

`TrendCard` (`components/ui/trend-chart.tsx`; series, geometry, peak and
words in `lib/trend.ts`). Plain SVG, no chart library, on the usual card.

- **Parts:** the title and, on the right, the headline total of the whole
  line (17px bold, tabular); one line of caption; the line, 56px tall and
  as wide as the card; the first and last labels under it ("This week" …
  "Week of Jan 17, 2027", "This month" … "Nov 2027"); then the peak in
  words ("Highest: $280.99, week of Dec 6").
- **The line:** 2px, `amber-text` (the graphic amber, 3:1 or more on the
  card in both themes), round caps and joins, over a 1px `line-2` baseline
  for zero. Zero sits on the baseline and the highest point 6px below the
  top. The box stretches to the card (`preserveAspectRatio="none"`) with a
  non-scaling stroke, so the line stays 2px at any width.
- **The peak:** a 10px `amber-text` dot ringed in the card colour, on the
  first highest point; none when everything is zero.
- **Motion:** when the page was opened by a user action (a navigation in
  this tab) the line draws in left to right (`trend-draw`: a clip from
  `@starting-style`, over `--motion-slow`), the dot fades in as it lands,
  and the headline counts up from zero once (`useCountUpOnce`). When the
  data changes (a payment marked paid, a subscription cancelled) the line
  draws again; the headline simply shows the new total. A page load shows
  everything finished. Reduced motion: always finished.
- **Never:** a glow, a gradient fill under the line, a dark or navy card,
  gridlines, or a tooltip you need to read the numbers.
- **Screen readers:** the chart is one image whose label reads the span,
  each week or month with money in it, and the peak; the labels under it
  are hidden from them, since the label already says it.

## Plan form

- **Store** is a combobox that takes any text (`components/plans/store-field.tsx`,
  Base UI Autocomplete). As you type it suggests your own stores first,
  newest first, then common ones (`lib/stores.ts`): names that start with
  what you typed, or have a word that does, before names that only contain
  it; at most 6; never the exact text already typed. Down and Up move,
  Enter takes one, Escape closes the list and keeps your text, Tab moves
  on. The list only opens when there's something to suggest. The combobox
  loads when the browser is idle or the field is focused (`StoreField`,
  about 46 KB that the form's first load doesn't carry); until then it's the
  same input, and it keeps focus and the caret when it swaps. Provider stays
  a native select: seven fixed choices, and the phone's own picker.
- **More details** (a `Disclosure`) holds the plan type, the first-payment
  switch and notes, which the provider's preset fills. Closed, it sums them
  up in a line ("Pay in 4, first payment at checkout"). It starts open when
  the plan differs from its preset or has a note (`hasMoreDetails`), and
  opens itself when one of its fields has an error. Months and APR stay in
  view for a monthly plan.

## Search, sharing and loading

- **One h1 per route,** in the server's HTML too. Pages whose header waits
  on stored data send their title as a visually hidden h1 in the loading
  state (`PageSkeleton title`), which the real header replaces: the home
  page sends the landing headline (`LANDING_HEADLINE`), the plan page
  "Plan".
- **Canonical URLs** on every page (`alternates: canonical(path)`), always
  on https://stackedtracker.vercel.app, previews included.
- **One list of public routes** (`lib/site-pages.ts`): the sitemap (/, plans, check,
  calendar, paycheck, subscriptions, loans, settings, data, about), `/llms.txt` (a
  paragraph on what Stacked is and that data stays in the browser, then the
  routes) and the canonicals all come from it.
- **JSON-LD** on the home page: a SoftwareApplication (FinanceApplication,
  Web, free) and a WebSite, both by Nikhil Boora.
- **Icons:** `app/icon.svg`, `app/favicon.ico` (16, 32 and 48px, built by
  `node scripts/make-favicon.mjs` from the same shapes) and the apple touch
  icon: an amber bar (#F59E0B) over two white ones on #131315, with
  16px corners on the 64px icon (iOS rounds the touch icon itself), no
  gradient.
- **What loads first.** `npm run report:js` prints each route's first-load
  JavaScript, gzipped. Anything that opens on demand is split out and loads
  when the browser is idle, or at once if it's reached for first
  (`components/lazy.ts`): the command palette and shortcuts list, the Add
  plan sheet, toasts, the bell's list, confirm dialogs, the calendar's day
  popover, the subscription and payment-options sheets, and the backup
  tools on Your data. Stand-ins look identical, so nothing blinks; focus
  returns where it was. What's left on every page is the framework (about
  133 KB) and the local database (Dexie, about 31 KB), which the sidebar
  badge and the bell's dot read at once.
- **Opening a page, and going Back.** Next keeps the last three pages in the
  document, hidden, dialogs and half-typed forms included. So whatever holds
  a dialog, a sheet or a form takes a key from `components/use-visit.ts`:
  opened from a link or a button it starts fresh, for this record or another,
  and Back returns to it as it was left, except that a confirm dialog is
  closed. A form that can be open on two pages makes its own ids (`useId`),
  or its labels point at the one left behind. The browser tests in `e2e/`
  hold this.

## Shell and breakpoints

| Width | Shell | Dashboard |
|---|---|---|
| Under 768px | Top row (bell, search), floating bottom nav, round + button | Phone layout |
| 768 to 1023px (`md`) | Same phone shell | Desktop layout |
| 1024px and up (`lg`) | 232px sidebar, 64px top bar with title and toolbar | Desktop layout |

- **Sidebar** (`components/layout/sidebar.tsx`; its background runs the
  whole page, behind it, for print and full-page captures): logo, a search link to
  `/plans#search`, Dashboard / Plans / Calendar / Paycheck / Subscriptions / Loans,
  then Settings (a gear), Your data and About at the foot. The red badge on
  Plans counts overdue payments.
- **Bottom nav** (phones and tablets): six items, Home / Plans / Calendar
  / Pay / Subs / Loans, 11px labels under 360px. "Subs" and "Pay" are the
  visible words and their accessible names are "Subs, Subscriptions" and
  "Pay, Paychecks": the visible word comes first (WCAG label in
  name), so "click Subs" in voice control matches and a screen reader still
  hears the full word.
- **Top bar** (`PageHeader`): the page title and the toolbar (the bell;
  this month, linking to the calendar; the sample-data pill in demo mode;
  Export data, linking to Your data; Add plan). No view tabs or toggles in
  the top bar. On the dashboard only, "Can I afford it?" sits just before
  Add plan from 1280px; below that (phones and tablets have no top bar, and
  from 1024px the bar is full with the sample-data pill) it's an outline
  button at the top of the dashboard, full width and 44px on phones.
- **The bell** (`BellMenu`, on the phone top row and in the toolbar): a
  button that opens a popover titled "Updates", with a red dot when it has
  anything. It lists, in this order: overdue payments ("1 payment is
  overdue", to Coming up), a free trial that ended and needs an answer
  ("Did you cancel Max?" / "The free trial ended Dec 2", to the question),
  a free trial ending within 3 days ("Disney+ trial ends in 3 days" /
  "Then $13.99 a month"), a subscription renewing
  tomorrow ("Netflix renews tomorrow"), and a price that went up in the
  last 30 days ("Spotify Premium went up to $11.99 a month" / "From $10.99
  on Nov 24, $12.00 more a year"). Each row links to its card. Empty, it
  says "Nothing needs you right now." It never asks for notification
  permission and nothing is pushed to the device: it's what the bell shows
  when you open it. The wording comes from `subscriptionAlerts`.
- **Sample-data pill** (`SampleDataPill`): "Sample data" with an Exit
  button inside, between the month and Export data, only in demo mode. A
  neutral outline (line-2 edge, 12px corners like the buttons beside it,
  not round: see the hard rules); amber stays on Add plan. The top bar
  stays on one row from 1024px. (The plans list has its own Upcoming, Paid
  and Overdue tabs, and the phone total card a Total / Next paycheck
  switch.)
- **Phone shell**: the bell (above) and the gear are 48px circles. Search
  ("Search plans", labelled in full for screen readers) submits to
  `/plans?q=`. The gear opens Settings. In demo mode, "You're
  viewing sample data" sits under the top row with a full-width, 44px
  outline Exit sample data button.
- **Exit sample data** is in four places (the pill, the phone bar,
  Settings, the command palette) and they share one state
  (`components/use-sample-data.ts`). What it deletes is `exitDemo`'s. The
  page then reloads: Settings on itself, anywhere else on the dashboard.
- **Container** (`PAGE_CONTAINER`): 448px max with 20px sides on phones.
  From tablets up it is fluid, filling the space (beside the sidebar from
  1024px) with 24px sides, 28px from 1024px and 40px from 1536px. No max
  width.
- **Grids follow the space they get, not the screen.** Plans, paychecks
  and subscription cards: `repeat(auto-fill, minmax(min(300px, 100%),
  1fr))`. Coming up beside Your plans and Subscriptions, and Renewing soon
  beside Free trials: side by side at 430px each or more. Stat tiles and the calendar's
  day panel use container queries (see below).
- **About** is one column of text, 65ch wide, with 17px section headings and
  a plain list of features (a name, then a paragraph, hairlines between).
  From 1280px the key findings sit beside it and stay in view.
- **Reading width.** About, Your data, the plan and pay-schedule forms are
  centred at up to 1024px (`max-w-5xl`), the landing page at up to 1152px.
- **The dashboard renders one layout at a time** (a media-query hook), so
  ids like `coming-up` stay unique. Other pages use one markup for every
  width and rearrange it with grid placement; DOM order is the phone order.
- **No sideways page scrolling.** On the dashboard one thing scrolls inside
  its own box on purpose: the phone's row of plan rings.

## Dashboard

**Stat tiles** (`StatTiles`, numbers from `buildStatTiles`): Total owed,
Due in {month} (with its share of that month's pay), Overdue (red when
there is any), and Left from {Friday's / your Dec 18} check (red with a
minus sign when it comes to less than $0). With any loan or bill stored,
that tile, the Paycheck page and the phone total card's last line also take off the loans and
bills due from the check, and say "after BNPL, loans and bills". Grid, by the
width it gets (a container query): 4 across from 880px, 2 from 400px,
otherwise 1, never 3 and an orphan; 14px gap. Each tile:
label, a tinted 34px icon chip, the 27px amount, one line of context.

**Due by week** (`DueTrendCard`, a trend chart, below): what's due each
Sunday-start week for the next 8 weeks, paid payments left out, missed ones
kept. At the top of the right-hand column on a wide screen; on a phone,
after Before payday.

**Paycheck flow chart** (`lib/paycheck-flow.ts`, `PaycheckFlowCard`): the
next two paychecks, split into Buy Now, Pay Later, loans and bills, and
what's left, and BNPL split by provider. Plain SVG, no chart library.

- Geometry: designed 905 wide, nodes 12px wide with 2px corners, all pay =
  400px. Drawn 1:1 at the card's width (measured with a ResizeObserver,
  never under 670px, what a 768px screen's card has room for), so the height
  (about 440px) and the 13px labels never change. Fixed at any width: 130px
  left of column 1, a 143px band right of column 2, 202px from
  column 3 to the edge. The two sets of ribbons share what's left equally.
  Gaps: 16px in the first two columns, 9px between providers, 17px before
  "Left for everything else". Nodes are at least 3px tall.
- **Where the chart doesn't fit** (phones, and anything under 768px) it's
  replaced by a compact list (`FlowBars`): each paycheck as one 28px stacked bar in the chart's
  colours, `flow-bnpl`, red for what isn't covered, `flow-income`, with its
  amounts under it; then every provider with a 10px dot; then "Left for
  everything else". Nothing scrolls sideways.
- The card measures itself to choose, so the chart is never cut off: at 768px
  and 1024px it only just fits the landing page's preview. The chart
  reaches 10px into the card's padding on both sides, which the empty space
  around its labels hides. `npm run check:layout` opens both pages at
  those widths.
- Ribbons are cubic curves from node edge to node edge, filled solid with
  `color-mix(in srgb, <node colour> var(--flow-mix), var(--surface))`.
- Labels: the same style in all three columns (BNPL's name a little larger,
  below), the name in 13px/700 ink and the
  amount (and share) in 12.5px/500 muted: on the next line, 17px down, or
  after the name for providers. Left of column 1, right of columns 2 and 3,
  centred on their node. Column 1 and 3 labels are pushed at least 21px
  apart; a moved one gets a short leader line.
- **The middle bands.** From each column 2 node one straight band in its
  tint runs 143px, and the money splits into the next ribbons where it ends,
  so no ribbon starts in empty space. The node's label sits on the band,
  16px from the node; its amount is `nav`, not `muted`, for 4.5:1 on the
  tint in both themes. A column 2 node under 36px tall has its label just
  above it instead, in room made for it. No other label touches a ribbon.
- Overdue payments count against the first check, exactly as on the
  Paycheck page. If BNPL is more than a check, a red "Not covered" source
  keeps every column balanced.
- The SVG is a group labelled with a one-sentence summary of every number,
  and visually hidden tables repeat them. The tables sit inside one
  `sr-only` box, never `sr-only` themselves: a table lays out at its
  content's width whatever its own width says, and pushed a 390px page
  sideways.
- **Loans & bills:** one node (`flow-loans`, a muted wine red) in column 2,
  under BNPL, only when something is due in these checks. A check pays BNPL
  first, then these, then what's kept, so BNPL's numbers never change. The
  money ends there: no band and nothing in column 3, so the space beside it
  is clear, and "Left for everything else" sits level with "Yours to keep".
  While the node or a ribbon into it is hovered, focused or tapped, a 232px
  panel in that space lists each one, largest first, up to nine; the node's
  name and a hidden table say the same. The phone list has a "Loans & bills"
  section instead. The landing page's chart stays BNPL only.
- **BNPL leads.** It and its providers are always at the top. Its name is
  13.5px/700 (its band has no room for more at 768px), Loans & bills is
  13px/600, and the loans ribbon is mixed fainter (`flow-mix-loans`),
  because it's often the bigger amount.
- **Preview mode** (on `/check`, `previewPlanId`): the plan being tried is
  kept out of its provider and gets its own node in column 3, "This
  purchase", between the providers and "Left for everything else". Its
  ribbon and bar are a 1.5px `amber-text` outline with no fill (3px when
  focused): money that isn't spoken for yet. Everything else is drawn as on
  the dashboard.
- **Highlighting a path:** hovering, focusing or tapping a node (a
  provider, a paycheck...) or a ribbon keeps its path lit (`flowPath`:
  where the money comes from and where it goes, never sideways) and dims
  the other ribbons to 25%, at `--motion-fast`. Only ribbons fade: bars stay
  as they are, and labels off the path go from ink to muted (6:1 or more).
  A ribbon's amount shows at its end, beside the node it runs to (`flowTag`),
  inside the chart and clear of every label. Every node and ribbon is focusable
  and announced with its amount ("Afterpay, $105.00"). A mouse leaving the
  chart, a tap or click anywhere else, or moving focus away clears it.

**Coming up**: overdue payments first (with Mark paid; focus moves to the
card's heading once the row disappears), then whole days until four
payments are shown. Each day has its total; "Busy week" tags the first
shown day of a week with two or more payments. **Your plans**: a 64px
progress ring per active plan, most owed first, with a red dot for a late
payment.

**Subscriptions** (`SubscriptionsCard`): under Your plans in the right-hand
column, and after Before payday on the phone. The monthly total (27px,
counts when it changes), "A month, 4 charging now", then the next renewal
and any free trial ending within 7 days (its amber badge, "Then $13.99 a
month"), each linking to its card on
Subscriptions. With no subscriptions it's one sentence and an "Add a
subscription" link. With subscriptions but no plans, the dashboard shows
the plans empty state with this card beside it (the landing page is only
for a visitor with neither).

**Loans** (`LoansCard`): after Subscriptions, and smaller: a 22px total owed
on loans, "Owed on loans, apart from your plans", then the next payment.
Beside the plans empty state it shows only once there's a loan or a bill.

**Phone**: the charcoal total card (total, plan count, a line per provider,
what's left of the next check), the sideways ring row, Before payday,
the paycheck chart as bars, Due by week, Subscriptions, Loans, then Coming up grouped by day, starting at the first payday.

## Can I afford it?

`/check` (`components/check/check-view.tsx`; the numbers and words from
`lib/simulate.ts`, pure and tested). A plan you haven't taken, tried
against your plans, subscriptions and pay schedule. Nothing is written to
the database.

- **Inputs:** Price, Provider (its preset fills the split, as in Add
  plan: Pay in 4 for most, 12 months at 0% for Affirm), Split (Pay in 4 or
  Monthly, a `SegmentedControl`), Months and APR % for monthly, and a date:
  "First payment" for Pay in 4 (the day you buy), "Purchase date" for
  monthly, with "First payment Jan 5, then monthly" under it. Every field
  stays editable. Validation is Add plan's own (`validatePlanForm`), so the
  check takes exactly what Add plan would save. The form is kept for the
  tab in sessionStorage (`lib/check-draft.ts`), so coming back finds it.
- **Before and after:** the "before" for each of the next two checks is
  `paycheckCommitment`'s less the loans and bills due from it
  (`dueFromCheck`), so it is the dashboard's number to the cent, and a line
  in each panel lists what was counted. "Left for everything else, both
  checks" under them is the chart's node of that name. Each
  check is a quiet `surface-2` panel: "Left from Dec 11 check", "$811.52 →
  $686.52" (17px bold, red with a minus sign under $0), then "Buy Now, Pay
  Later 29% → 40% of $1,150.00, plus $14.98 in subscriptions".
- **One sentence of facts** above them, read out (`role="status"`) as the
  numbers change: "This would take 11% of your Dec 11 and Dec 25
  paychecks." Never a judgment ("bad", "risky", "safe" are tested against).
  A check that would go below $0, from Buy Now, Pay Later or with the
  subscriptions due in its window, is said plainly in `red`: "Your Dec 11
  paycheck would be $250.00 short: Buy Now, Pay Later would take 122% of
  it."
- **The flow chart** in preview mode (above), full width under them.
- **The next 6 weeks:** six Sunday-start weeks, a bar each: what's already
  due as a solid bar in the BNPL ribbon colour, this purchase on top as an
  `amber-text` outline, the total above in short money ("$406") and the
  Sunday under it ("Dec 13"). Bars ease to new heights (`--motion-slow`)
  when the inputs change; on load they're simply there. A hidden table
  repeats the numbers.
- **Add this plan** (primary) opens Add plan with the plan filled in and the
  store left to type; its back link returns to the check. Saving clears the
  check. "Nothing is saved until you add it" sits beside the button.
- **No pay schedule:** an empty state, "Add your pay schedule first", with
  a link to Paycheck.

## Calendar export

"Add to calendar" (`components/add-to-calendar.tsx`; the file from
`lib/ics.ts`, pure and tested) is an outline button on `/calendar`, under
the month, and in a Calendar card on Your data. It reads what's stored in
this browser, builds an iCalendar file and downloads it
(`stacked-payments-2026-12-05.ics`); nothing is sent anywhere. One line
sits under the button: "Export again after you change plans; your calendar
won't update on its own." A short status line says how many events were
downloaded. The builder loads on the first tap, not with the page.

- **The file** follows RFC 5545: CRLF line endings, lines folded at 75
  octets (counted in UTF-8 bytes, never inside a character), TEXT values
  escaped (backslash, semicolon, comma, newline), one VCALENDAR with
  `PRODID:-//Stacked//EN`.
- **Events:** one all-day VEVENT per unpaid installment ("Klarna · Nike
  $35.00"; missed ones count as unpaid) and per subscription renewal in the
  next year ("Subscription · Netflix $15.49"). Each has a VALARM at 9 AM
  the day before (`TRIGGER:-PT15H`). A free trial's last day is its own
  event ("Trial ends · Disney+ $13.99", in place of that day's renewal)
  with the alarm 2 days before (`TRIGGER:-P1DT15H`).
- **Loans and bills:** each loan payment, card payment and bill in the next
  year ("Loan · Honda Civic $195.91", "Card · …", "Bill · Electric $68.00"),
  alarm the day before. UIDs `debt-<id>-<date>@…` and `bill-<id>-<date>@…`.
- **Stable UIDs:** `plan-<plan id>-<installment index>@stackedtracker.vercel.app`
  and `sub-<subscription id>-<date>@…`, the same on every export, so
  importing again updates events instead of adding copies.

## Installable and offline

Stacked can be added to a home screen and opens without a connection: the
plans are already in this browser, so all a visit needs is the page and
its scripts.

- **Manifest** (`app/manifest.ts`): name and short name "Stacked",
  `display: standalone`, `start_url` and scope `/`, theme and background
  `#0a0a0b` (motion-2's dark page). Icons in `public/icons/`, 192 and
  512px plus a 512px maskable one whose bars sit at 80% inside the safe
  zone, all drawn by `node scripts/make-favicon.mjs` from the same shapes
  as `app/icon.svg` (the favicon comes out byte-for-byte the same). iPhone:
  `apple-mobile-web-app-capable`, title "Stacked", and status bar
  `black`, fixed in the HTML (the offline page has the same tag): a solid
  black bar with white text, and the page starts below it, in both themes.
  iOS reads the tag as served and ignores one a script sets, so it doesn't
  follow the theme.
  The viewport is `viewport-fit=cover` and everything at an edge pads by
  `env(safe-area-inset-*)`, the same way in both themes: the phone top row
  `20px + inset-top` (the inset is 0 under the solid bar, so nothing is
  padded twice), the desktop header, sidebar and command palette by
  inset-top, the bottom nav, + and toasts at `max(24px, inset-bottom)`, the
  body's sides by the left and right insets, sheets by inset-bottom.
- **Service worker** (`public/sw.js`, by hand): registered by
  `components/service-worker.tsx` in production builds only, after load,
  as `/sw.js?v=<build>` (the commit on Vercel), so every deploy is a new
  worker with its own `stacked-static-<build>` and `stacked-pages-<build>`
  caches; activate deletes every other Stacked cache.
  `/_next/static/*` is cache first; page navigations are network first,
  saved as they load, and offline fall back to the saved page (any
  `?query`), then to `public/offline.html`. Analytics, data requests and
  other sites are left alone. A first visit hands the worker what it
  already loaded, so that visit opens offline too.
- **Updates:** a new worker installs and waits. A toast says "Update
  available" with Reload (no timeout); only that tap posts SKIP_WAITING,
  and the page reloads once the new worker has taken over. Ctrl/Cmd+Z
  presses only Undo toasts, never Reload.
- **Offline page:** one card in the app's tokens for light and dark (the
  saved theme applied before paint), the app icon, "You're offline", one
  sentence, Try again (amber, 44px) and Open the dashboard (outline, 44px).
  Self-contained: nothing to fetch.

## Subscriptions

`/subscriptions` (`components/subscriptions/`). Typed in by hand, stored on
the device like plans; nothing is linked to a bank. The money and the
words come from `lib/subscriptions.ts`; the page only lays them out.

- **Summary tiles** (`Tile` / `TileGrid`, shared with the dashboard; numbers
  from `buildSubscriptionTiles`): Monthly total, Next renewal, Trials ending
  (what they'll add a month), Price rises (what the last 30 days' rises add
  a year). `compact`: two across even on a phone, four from 880px.
- **Charges by month** (`ChargesTrendCard`, a trend chart, below): what
  subscriptions will charge each calendar month for the next 12, this
  month from today on. A yearly renewal stands out as the peak; a trial
  counts from the day it ends; paused and cancelled ones count nothing.
- **Renewing soon** (the next 30 days, with their total) beside **Free
  trials** and **Price changes**, 430px each or more, else stacked. A
  trial's first charge is in Renewing soon with its badge in amber text in
  place of the date; Free trials lists each with "Then $13.99 a month" and
  the badge.
- **All subscriptions**: a card each, sorted: trials that ended and need an
  answer, then trials ending within 3 days (soonest first), then active
  ones by next charge, then paused, then cancelled. Name, category, price
  and cycle; a line with a tag (the trial badge in amber; Paused or
  Cancelled in grey), when it renews, and the price read the other way
  ("$185.88 a year"); the
  last price change, amber when it went up; notes. Actions: Edit, Log price
  change, and Mark cancelled (or Mark active), each with an Undo toast.
- **Add and edit** use the Add plan pattern: a card of fields, a
  full-width save with the thin progress bar, Hold to delete when editing.
  In a `BottomSheet`, which from 768px is a 560px column rising from the
  bottom edge rather than the full width. The **Free trial** switch (under
  Name, a 46px hit band) swaps Status and Next renewal for Trial ends, and
  the price becomes "Price after the trial" ("Nothing is charged until
  then. The first charge, at the price after the trial, is the day it
  ends."). A trial is always active.
  Editing the price corrects it (a typo); a real change goes through **Log
  price change**: the new price and since when (today by default, never
  in the future, never before the last change), with "Up 16.1%, $30.00
  more a year" shown as you type. The old price stays in the history.
- **Free trials** (`isTrial`, `trialEndsOn`, `priceAfterTrial`; the
  price after the trial is always the price): the badge reads "Trial ends
  in 3 days" (2 days or more), "Trial ends tomorrow", and "Trial ends
  today" on the last day (amber, `bg-amber-bg text-amber-text-strong`). Nothing is charged before
  the end date; the first charge is that day. After it, the badge reads
  "Trial ended" and a card at the top of the page asks once, "Did you
  cancel Disney+?" ("The free trial ended Dec 7. Kept, it's $13.99 a month
  from then."), with two outline buttons, Kept it and Cancelled (44px on
  phones, two across). Kept it makes it a regular subscription renewing
  from the end date; Cancelled marks it cancelled (it drops to the bottom,
  costing nothing, and Mark active brings it back). Either answer has an
  Undo toast; once answered there's nothing to ask, so it isn't asked
  again. Until answered it counts as charging. The calendar file marks a
  trial's end ("Trial ends · Disney+ $13.99") with a reminder 2 days
  before.
- **Older data:** Dexie v5 added the trial fields without rewriting
  anything. Rows saved before (no `isTrial`, or the old status "trial"
  with `trialEnd`) are read through `normalizeSubscription`
  (`lib/stored-subscription.ts`), and backups without the fields import
  the same way; a row takes the new shape only when it's next saved.
- The floating + on this page adds a subscription, not a plan; the toolbar
  keeps Add plan. `/subscriptions?add=1` opens Add (the command palette's
  "Add subscription").
- Copy states facts: what it costs, when it charges. It never says to
  cancel anything.

## Loans

`/loans` and `/loans/view?id=…`. A secondary section: Buy Now, Pay Later
stays first on the dashboard, the landing page and the phone's nav.

- **The page:** four stat tiles (Owed, Monthly, Next due, Bills), the loan
  and card grid, the payoff planner, then Bills. The top bar keeps Add
  plan; "Add a loan or card" is on the page. `?add=1` and `?add=bill` open
  the forms.
- **Debt card:** a ring like the plan rings, in `flow-loans`, never a
  provider colour; balance today, monthly payment, payoff date, interest
  still to pay, percent paid.
- **The form** shows only the fields the type needs. Mortgages have escrow
  and PMI; cards have a fixed payment or the minimum. It says loans are
  fixed-rate only. The start date is never guessed.
- **Extra-payment simulator:** one sentence that updates as you type ("Pay
  $100 more a month: done Jan 2046 instead of Oct 2054, saves $34,143 in
  interest"). Nothing is saved until "Save this extra payment".
- **Payoff planner** (`lib/payoff.ts`): from two debts up. An extra monthly
  amount, then two equal panels, "Highest interest first" (saves the most)
  and "Smallest balance first" (quick wins), each with a debt-free month,
  total interest and the order. A paid-off debt's payment moves to the next
  one. Neither is marked as the right one, and nothing is saved.
- **Calendar:** loans and bills are neutral squares, providers are dots.
  They have no "paid" mark, so past days show the amount, muted. They don't
  count toward busy weeks.
- **Statement import** (`lib/lenders.ts`): payments found by lender name get
  their own section, "Loan and card payments", with "Add this loan".
- Under every result: "Estimates. Your lender's statement is the final
  word." A payment that doesn't cover the interest "never pays it off". No
  word judges a debt or a choice.

## Settings

`/settings` (`components/settings/settings-view.tsx`): four cards, two
across from `md`, centred at up to 1024px.

- **Appearance:** System / Light / Dark in a `SegmentedControl`.
- **Sample data:** "You're viewing sample data." with Exit sample data, or
  "Sample data is off."
- **Your data:** one line and a link to `/data` (which stays where it is).
- **About:** a link to `/about`.

The page renders in the browser only, so the saved theme is selected in the
first render and the highlight never slides into place on load.

## Footer and credits

"Built by Nikhil Boora" (the name links to the GitHub profile), then
"Published Dec 4, 2026 · Updated Dec 22, 2026", each date in a
`<time dateTime>` (`SiteDates`), then the disclaimer (held to 65ch inside
the full-width footer, like every paragraph).
The middle dot is the one exception to the rule at the top, as asked for.
Published is `PUBLISHED` in `lib/site.ts`, set by hand. Updated is `UPDATED`,
the day of the build in New York (`next.config.ts`), so every deploy moves
it; the sitemap's lastModified, JSON-LD's dateModified and
article:modified_time use it too. Both are formatted with
`formatDateWithYear` (always with the year). `<meta name="author">` comes from the metadata export.

"Send feedback" (About and Your data) is a 44px-tall text link with a faint
resting underline; the full underline draws left to right on hover or
keyboard focus (`link-draw`). On Your data, under Export my data: "Last
backup: never", "Last backup: today" or "Last backup: Nov 20", the day this
browser last exported (`lib/last-backup.ts`, kept in localStorage beside
the theme; importing or sample data don't change it).

## Store avatars

`StoreAvatar`: the store's first letter on its provider's tinted pair.
Decorative (`aria-hidden`); the store name is always written next to it.
38px with 12px corners on desktop lists, 44px circles on the phone.

## Tone

- Second person, plain English, short sentences: "Left from Friday's
  check", "1 payment, then you're paid Friday", "Nothing left to pay."
- Calm, not alarming. State the fact and the amount, then where to go next.
  No exclamation marks, no shame.
- No jargon: "overdue", not "delinquent"; "take-home", not "net pay".

## Accessibility (non-negotiable)

- Text contrast is at least 4.5:1 in both themes; UI boundaries, focus
  outlines and meaningful graphics at least 3:1.
- Every interactive element shows a 2px `amber-text` focus outline.
- The calendar keeps its roving tabindex, arrow/Home/End keys, a full
  `aria-label` per day and the screen-reader "Stacked week" text.
- Touch targets on phones are at least 44px.
- Rings, dots, avatars and bars are `aria-hidden`; the same facts are in
  text. The flow chart has a text summary and tables.
- Repeated buttons carry their row in hidden text ("Mark paid: Nike,
  $35.00"); "See all" and "Manage" say what they open.
- The landing page's dashboard preview is `inert`: a picture with a caption,
  not a second set of links.

## Link-preview card

`app/opengraph-image.tsx` renders the 1200×630 card for LinkedIn, X and
iMessage in the dark tokens: the logo and wordmark, the headline in Manrope
800, and three stat tiles with the sample numbers. Fonts are Manrope WOFF
files in `assets/fonts/` (the renderer can't read WOFF2; licence in
`OFL-Manrope.txt`). `public/readme-banner.png` is a copy of this card;
re-export it if the card changes.

## Don'ts

- Everything in the hard rules above.
- No stock photos, illustrations or provider logos (names as text only).
- No raw Tailwind palette colours (`amber-500`, `emerald-500`...) in
  components. Add a token instead.
- No money or date math in components: it lives in `lib/`, with tests.
- No new chart library: charts are plain SVG.
