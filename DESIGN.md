# Stacked design system

A calm, paper-like look for a money app. Sage and cream, one serif for the
things that matter, plain English everywhere. All tokens live in
`app/globals.css`; components use the Tailwind names in the last column, never
raw hex values.

## Type

| Role | Font | Use |
|---|---|---|
| Display | **Instrument Serif** (400, normal + italic) | The "Stacked" wordmark, page and section headings, big numbers (total owed, % committed, plan remaining), store names |
| Body | **Geist** (variable) | Body copy, labels, buttons, small amounts, dates |

- Both load through `next/font/google` in `app/layout.tsx`. Tailwind classes:
  `font-display` and `font-sans` (default). `font-heading` maps to the display font.
- Instrument Serif has a single weight. Never put `font-medium`, `font-semibold`, or
  `font-bold` on serif text. Synthetic bold is turned off globally.
- The serif runs small next to Geist, so size it up: page `h1` `text-4xl`,
  section `h2` `text-2xl`, hero numbers `text-6xl`.
- Small amounts and dates stay in Geist with `tabular-nums` so columns line up.
- Italic is for a single accent word, such as the weekday in the greeting or a
  word in the landing headline.

## Color

### Core

| Token | Light | Dark | Tailwind |
|---|---|---|---|
| Background | `#EEF1EA` | `#0F1412` | `bg-background` |
| Card | `#FFFFFF` | `#171E1B` | `bg-card` |
| Card border | none (transparent) | `#26302B` | `border-card-border` |
| Ink / cream text | `#1F2A24` | `#EDE6D6` | `text-foreground` |
| Muted text | `#4B5A51` | `#A8A08F` | `text-muted-foreground` |
| Sage (fills: buttons, focus, ring, today) | `#4D7C5A` | `#7FB08A` | `bg-primary`, `ring-ring` |
| Sage ink (text and links) | `#446F50` | `#7FB08A` | `text-sage-ink` |
| Muted fill (tracks, skeletons, hover) | `#E3E8DF` | `#1F2824` | `bg-muted` |
| Hairline border | `#DCE2D7` | `#26302B` | `border-border` |
| Input border | `#7F8C83` | `#647069` | `border-input` |

Sage `#4D7C5A` on the light background is only 4.23:1, so it is never used for
text there. Text and links use sage ink `#446F50` (5.06:1 on the background,
5.78:1 on a card).

### Status

| Token | Light | Dark | Tailwind |
|---|---|---|---|
| Overdue card | `#FBEDE7` | `#2A1712` | `bg-overdue` |
| Overdue border | none | `#5C2A1E` | `border-overdue-border` |
| Overdue heading / amounts | `#8A2F1A` | `#FCA5A5` | `text-overdue-ink`, `text-destructive` |
| Overdue body text | `#6E3324` | `#E8C4B8` | `text-overdue-ink-2` |
| Busy-week card | `#FEF3E2` | `#211F11` | `bg-stacked-surface` |
| Busy-week border | none | `#423210` | `border-stacked-border` |
| Busy-week heading | `#965A00` | `#F59E0B` | `text-stacked-heading` |
| Busy-week body text | `#654716` | `#E5D2B0` | `text-stacked-body` |
| Amber fill (calendar band, commitment bars) | `#D97706` | `#F59E0B` | `bg-stacked` |
| Logo top bar | `#D97706` | `#F59E0B` | `fill-logo-bar` |

**Amber is reserved.** It means "stacked week" (plus the logo bar). Don't use it
for banners, warnings or decoration.

**Overdue outranks busy week.** The two cards share one recipe (tinted
surface, border in dark mode, coloured serif heading), but the busy-week card
is a step quieter: heading 5.1:1 (light) / 7.7:1 (dark) against overdue's
7.3:1 / 9.0:1, and a fainter dark border (1.5:1 against the background, vs
1.6:1). Keep it that way when changing either card.

**Commitment levels** (paycheck ring and bars): under 50% is sage
(`bg-primary`), 50% to under 100% is amber (`bg-stacked`), and 100% or more is
overdue ink (`bg-destructive`). The percentage is always printed as text.

### Providers

Light mode runs light to dark so no two providers share a lightness. Colour is
never the only signal: every swatch sits next to the provider's name.

| Provider | Light | OKLCH L | Dark | OKLCH L | Tailwind |
|---|---|---|---|---|---|
| Klarna | `#D9A441` | .75 | `#E5C07B` | .83 | `bg-provider-klarna` |
| Zip | `#A88B6A` | .66 | `#8C7A5C` | .59 | `bg-provider-zip` |
| Afterpay | `#C2410C` | .55 | `#FB923C` | .76 | `bg-provider-afterpay` |
| Sezzle | `#7D4A6E` | .48 | `#EBC9E1` | .87 | `bg-provider-sezzle` |
| Affirm | `#2F5A3B` | .43 | `#7FB08A` | .71 | `bg-provider-affirm` |
| PayPal | `#243A55` | .34 | `#7393B3` | .65 | `bg-provider-paypal` |
| Other | `#22272A` | .27 | `#666F69` | .53 | `bg-provider-other` |

In light mode the neighbours are at least 0.05 L apart; in dark mode, at least
0.046. Every dark swatch is at least 3:1 against the card. Calendar dots carry
a 1px ring in the card colour (`ring-1 ring-card`) so tan and gold dots stay
distinct on the amber stacked-week band.

## Shape and layout

- **Mobile-first.** A single 448px column on phones; wider screens follow
  "Responsive layout" below.
- **Cards** use the `surface` utility: white card, `rounded-2xl`, a transparent
  border in light mode (it still shows in Windows high-contrast mode) and
  `#26302B` in dark. Padding is usually `p-5`. No shadows except the floating
  "Add plan" button.
- **Buttons are pills** (`rounded-full`). The primary button is sage with
  white text in light mode and `#0F1412` text in dark. The outline button is a
  card with an input-colour border.
- **Inputs** sit on `bg-card` with a `border-input` edge, so they read as
  fields on the tinted background.
- **Overdue card:** `bg-overdue`, `rounded-2xl`, serif heading in
  `text-overdue-ink`, and one plain-English sentence in `text-overdue-ink-2`
  naming each payment, with each store linked to its plan.
- **Busy-week card:** built like the overdue card. `bg-stacked-surface`
  (amber at low opacity), `border-stacked-border`, `rounded-2xl`, serif
  headline in `text-stacked-heading`, then a line of facts in
  `text-stacked-body`. The calendar's day panel uses the same tokens for its
  "A busy week." note (lead phrase in `text-stacked-heading`), and stacked
  weeks in the month grid get a light `bg-stacked/15` band. Nothing puts text
  on solid amber.
- **Provider bar:** a row of rounded segments with 2px gaps, widths set by
  amount owed. Decorative (`aria-hidden`), always paired with a text legend.

## Responsive layout

One codebase, Tailwind breakpoint prefixes only. The phone layout is the
baseline and never changes when a wider layout is added: wider screens only
add classes with `md:`, `lg:` or `xl:`.

| Device | Width | Tailwind | Navigation | Page column (`PAGE_CONTAINER`) |
|---|---|---|---|---|
| Phone | < 768px | (none) | Top header | 448px max, 16px sides |
| Tablet | 768–1023px | `md:` | Top header | 768px max, 32px sides |
| Laptop / desktop | 1024px and up | `lg:` (`xl:` at 1280px) | Left sidebar, 240px (256px at `xl`) | Fills the space beside the sidebar, 1280px max, 32px sides (40px at `xl`) |

**Rules**

- **One container.** Header, main, footer, demo banner and floating button
  all use `PAGE_CONTAINER` (`components/layout/container.ts`), so edges line
  up at every width.
- **Navigation.** Phones and tablets get the top header (and the floating
  "Add a plan" pill on Plans). From `lg`, a persistent sidebar holds the
  logo, Dashboard / Plans / Calendar / Paycheck, an "Add a plan" button, and
  About / Your data. Only one is ever displayed, so screen readers see one
  "Main" nav.
- **DOM order is the phone order.** Wider layouts move things with CSS grid
  placement (`col-start`, `row-span`, `order`), never by duplicating markup,
  so reading and tab order stay sensible. Only non-focusable content (the
  busy-week block) is moved out of reading order, and only on tablet and up.
- **Fill the width with columns, not stretched content.**
  - Dashboard: the total card spans the top. Below it, the 1–3 status cards
    (paycheck, overdue, busy week) pair up on tablet and share one row on
    laptop. Next 14 days is a full-width panel.
  - Plans: a grid of cards, 2 columns on tablet and 3 on laptop.
  - Plan detail and forms: two columns on laptop. Details or form on the left,
    the payment schedule on the right (sticky).
  - Calendar: bigger cells from tablet. The selected day moves to a sticky
    side panel from `xl` (at 1024–1279px, the space beside the sidebar is
    tablet-sized and a panel would shrink the grid).
  - Paycheck: paychecks in 2 columns on tablet. On laptop, "due before
    payday" is a sticky left column.
  - Data: export and import side by side from tablet.
  - About: the story on the left, key findings in a sticky right column on
    laptop.
  - Landing: feature cards and the privacy / story cards side by side from
    tablet; a two-column hero from `xl` (at 1024–1279px the hero stays
    centred, because two columns beside the sidebar would be too narrow).
- **Readable measure.** Forms stop at `max-w-xl` (576px) per column, and prose
  at roughly 65 characters. Inputs never stretch across a wide screen.
- **Components adapt to their box, not the window.** Cards that can land in
  narrow or wide slots use container queries (`@container` with `@xl:` or
  `@[18rem]:`). Payment rows become one table-like line in wide lists, and
  the paycheck card stacks its ring above the text in a narrow column.
- **No horizontal scrolling** at any width. Long text truncates or wraps, and
  grid tracks use `minmax(0, …)` so content can't force a column wider.
- **Sticky side panels** use `lg:sticky lg:top-10` (or `xl:`) and
  `self-start`, so they stay in view next to long lists.

## Tone

- Second person, plain English, short sentences: "Here's where you stand",
  "is still yours", "2 payments need a look", "A busy week is coming."
- Calm, not alarming. State the fact and the amount, then where to go next.
  No exclamation marks, no shame.
- No jargon: "past due", not "delinquent"; "take-home", not "net pay".

## Accessibility (non-negotiable)

- Text contrast is at least 4.5:1 in both themes. UI boundaries, focus rings
  and meaningful graphics are at least 3:1.
- Every interactive element shows a 2px sage focus outline (`:focus-visible`
  in `globals.css`, or `focus-visible:ring-3 ring-ring`).
- The calendar keeps its roving tabindex, arrow/Home/End keys, full
  `aria-label` per day, and the screen-reader "Stacked week" text.
- Touch targets are at least 44px (`h-11`).
- Charts, rings and dots are `aria-hidden`; the same numbers are always in
  text.
- Focusable elements with a background or rounded shape (logo links, cards)
  set a matching radius so the focus outline follows their corners.

## Link-preview card

`app/opengraph-image.tsx` renders the 1200×630 card shown on LinkedIn, X and
iMessage, in the dark tokens: logo and wordmark, the landing headline in
Instrument Serif, and a slice of the dashboard with the sample numbers. Its
fonts are WOFF files in `assets/fonts/` (the renderer can't read WOFF2). The
README banner (`public/readme-banner.png`) is a copy of this card; re-export it
if the card changes.

## Don'ts

- No gradients, stock photos, illustrations, or provider logos (names as
  text only).
- No raw Tailwind palette colours (`amber-500`, `emerald-500`, and so on) in
  components. Add a token instead.
- No money or date math in components: it lives in `lib/`.
