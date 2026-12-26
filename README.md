![Stacked: all your Buy Now, Pay Later plans in one place](public/readme-banner.png)

# Stacked

**Live: [stackedtracker.vercel.app](https://stackedtracker.vercel.app)** · no sign-up needed. Tap "Try with sample data" to look around first.

Built by [Nikhil Boora](https://github.com/NikhilBoora4862). Published Dec 4, 2026.

Stacked is a free web app that shows all of your Buy Now, Pay Later (BNPL) plans in one place. You add your plans from Afterpay, Klarna, Affirm, PayPal Pay in 4, Sezzle, Zip, or any other provider. Stacked then works out every upcoming payment and shows what you owe in total, when each payment is due, and how much of your next paycheck is already committed.

Everything runs in your browser. You don't need an account, and without one your financial data never leaves your device. An optional account keeps more than one device the same, with your data encrypted before it's sent.

## Why I built it

I'm a high school student, and I wrote a working paper on BNPL adoption among Gen Z:
[*Decoupling Pain of Paying: Behavioral Biases, Mental Accounting, and Default Risks in Buy Now, Pay Later (BNPL) Adoption Among Gen Z Consumers*](public/bnpl-paper.pdf).

The paper argues that splitting a purchase into small payments makes it feel cheaper than it is. It also argues that several small plans running at once, each in a different app, are easy to lose track of. No single provider can see the plans you have with the others. Section 6.3 of the paper proposes an aggregate view that adds them all up, and Stacked is that view. The app's `/about` page has more background and the key findings.

## Features

- **Dashboard:** total owed across every plan with a breakdown by provider, what's due in the next 14 days, your next payment, overdue payments, and how much of your next paycheck is already committed.
- **Stacked-week warnings:** flags weeks where two or more payments land at once.
- **Calendar:** a month view with each payment on its due date, color-coded by provider. Tap a day for details. The viewed month is kept in the URL, so refresh and the back button work.
- **Paycheck view:** enter your pay schedule (weekly, biweekly, semimonthly, or monthly) to see what percentage of each upcoming paycheck is already committed to BNPL, and what's left after it and any loans and bills.
- **Can I afford it?** (`/check`): type a price, a provider and a split (Pay in 4 every two weeks, or monthly with months and APR) to see what the plan would leave from your next two paychecks, before and after, with the flow chart and the next six weeks. Loans and bills due from those checks are taken off too, and listed. Nothing is saved until you tap Add this plan, which opens Add plan filled in.
- **Install it, use it offline:** add Stacked to your home screen and it opens like an app, with or without a connection. A hand-written service worker keeps the app's own files (never your data, which is already in your browser); when a new version is ready, a small "Update available · Reload" note waits for your tap.
- **Free-trial countdown:** mark a subscription as a free trial with its end date and the price after. It shows "Trial ends in 3 days" (or "Trial ends today") in amber, sorts to the top in its last 3 days, and appears in Renewing soon, the bell and the calendar file (with a reminder 2 days before). Once it ends, Stacked asks once: "Did you cancel?" Kept it turns it into a regular subscription; Cancelled marks it cancelled.
- **Add to calendar:** download a calendar file (.ics) of every unpaid payment and the next year of subscription renewals, loan payments and bills, each with a reminder the day before, from the Calendar page or Your data. It's built on your device and nothing is sent anywhere. Events keep the same IDs, so exporting again updates them instead of adding copies.
- **Plans:** add and edit plans with provider presets, preview the full schedule before saving, and mark payments paid or missed.
- **Extra payments:** see how paying more shortens a plan, with undo.
- **Subscriptions:** a side feature, not from the paper: type in your subscriptions to see their monthly cost, what renews next, which free trials are about to start charging, and price rises. Nothing is linked to a bank.
- **Import a statement** (`/import`): read a CSV statement from your bank or card to find subscriptions you aren't tracking, price rises, free trials that turned into charges, duplicate or unusual charges, fees, and Buy Now, Pay Later payments, including ones that match a plan and can be marked paid, and loan and card payments you can add to Loans. Chase, Bank of America, Capital One, American Express, Discover, Wells Fargo, Citi and Apple Card files are recognized; for any other bank you pick the columns. The file is read in your browser and never uploaded, importing it twice adds nothing, and you can delete what was imported in Your data. "Try with a sample statement" shows it with made-up charges.
- **Loans and bills** (`/loans`): a secondary section, not from the paper. Type in a mortgage, a car, student or personal loan, a credit card, or a regular bill. Each loan shows its balance today, payoff date and interest still to pay, with the full schedule and an extra-payment simulator on its own page. The payoff planner compares highest interest first with smallest balance first across every debt, BNPL plans included. Loan payments and bills also show on the paycheck chart, the calendar and the calendar file. Fixed rates only, and every result is an estimate.
- **Supported plan types:** Pay in 4, pay in 30 days, and monthly installments with APR, using standard amortization.
- **Sample data:** "Try with sample data" loads realistic example plans without touching your own data.
- **Optional accounts and sync:** sign in with Google, an email and password, or an email link, then turn on sync to keep your devices the same. Your data is encrypted on your device with a passphrase only you know. It works offline and catches up later, asks before anything is replaced, and shows where it stands in Settings. Nothing in Stacked needs an account.
- **Export and import:** back up or restore everything as a JSON file.
- **Light and dark mode:** follows your device by default; pick System, Light, or Dark in Settings and it's remembered in this browser, with no flash of the other theme on load.
- **Layouts for phone, tablet, and desktop.**
- **Accessible:** keyboard navigation (arrow keys move around the calendar), screen-reader labels, and WCAG AA text contrast in both themes.

## Screenshots

All screenshots use the built-in sample data.

![Dashboard in light mode: $1,740.15 owed across five plans, a flow chart of where the next two paychecks go, the payments coming up, plan progress and subscriptions](docs/screenshots/dashboard-light.png)

![A Klarna plan for Zara with a $25 extra payment previewed: the last payment is covered, the one before drops to $19.98, and the plan now finishes Dec 19 with $42.47 left](docs/screenshots/plan-extra-payment-light.png)

| Calendar (dark mode) | Paycheck view |
| --- | --- |
| ![Calendar for December 2026 in dark mode, busy weeks shaded amber and today, December 3, selected](docs/screenshots/calendar-dark.png) | ![Six upcoming paychecks, each showing the share already committed to Buy Now, Pay Later](docs/screenshots/paycheck-light.png) |

<p align="center"><img src="docs/screenshots/phone-light.png" alt="The dashboard on a phone: total owed by provider with a Total and Next paycheck switch, plan progress rings and what is due before payday" width="300"></p>

## Tech stack

- [Next.js](https://nextjs.org) (App Router) and TypeScript in strict mode
- [Tailwind CSS](https://tailwindcss.com) and [shadcn/ui](https://ui.shadcn.com)
- [Dexie](https://dexie.org), a wrapper around the browser's built-in IndexedDB storage, for local data
- [Supabase](https://supabase.com) for optional accounts and storing what they sync, and the browser's own [Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API) for encrypting it first
- [zxcvbn-ts](https://github.com/zxcvbn-ts/zxcvbn) for refusing a sync passphrase that's easy to guess. It runs on your device, and is downloaded only when you choose one
- [date-fns](https://date-fns.org) for date math
- [Vitest](https://vitest.dev) for tests
- Hosted on [Vercel](https://vercel.com), with Vercel Web Analytics for page views

## How it's tested

The test suite has **2,612 tests across 88 files**, run with Vitest.

- All payment logic lives in `lib/schedule.ts` as pure functions with full test coverage.
- The UI never does its own date or money math.
- Edge cases covered by the tests:
  - odd-cent splits, with the remainder on the first payment
  - purchases on Jan 31 and other month-end dates, which clamp to shorter months
  - leap years and 0% APR
  - interest rounding, with the final payment adjusting so the total is exact
  - fully paid plans and payments marked missed
  - paycheck windows across every pay frequency
- The pieces built on that logic have their own tests:
  - dashboard totals, the stat tiles and the Coming up list
  - the paycheck flow chart's numbers and layout
  - the plans-list order and plan search
  - the calendar grid and its URL handling
  - date and money formatting
  - form validation
  - storage, which runs against an in-memory IndexedDB
  - loans and cards: known payments ($300,000 at 6.5% for 30 years is $1,896.20 a month), rounding, extra payments, a card that never pays off, and the payoff planner
  - backup import and export
  - statement import: every bank layout, merchant names, each kind of finding, and the database upgrade
  - encryption: wrong passphrases, tampered and swapped records, and a second implementation that has to open what the app wrote
  - sync passphrases: weak ones refused, five random words accepted, and the checker kept out of every page's download until it's needed
  - sync: whole devices going offline, conflicting and losing their connection halfway, against the real SQL in a real Postgres ([PGlite](https://pglite.dev)), including that one person can't reach another's rows
- Money is always stored as integer cents, and dates as `YYYY-MM-DD` calendar dates, which avoids floating-point and timezone bugs.

```bash
npm test
```

A layout check opens every page in headless Chrome at phone width (390px), with no data and with the sample data, and fails if any page scrolls sideways, if the paycheck chart doesn't fit its card on a small tablet, or if any hover style sits outside `@media (hover: hover)` (a tap on a phone would leave it stuck on). With `--audit` it also runs 1440px and both themes, and reports text under 11px and phone tap targets under 44px. It needs Chrome and a running build:

```bash
npm run build && npx next start -p 3100
npm run check:layout -- --base http://localhost:3100
```

Browser tests walk through the built app in headless Chrome, without reloading: delete a plan and add another, leave a form half typed, go Back. They check that dialogs and forms start fresh each time, and that Back returns to a page as you left it. They need Chrome too, and serve the build themselves:

```bash
npm run build && npm run test:browser
```

## Privacy: local-first by design

- **Without an account:** plans, payments, your pay schedule, loans, bills, and any imported statements are stored only in your browser's IndexedDB. Nothing is uploaded.
- **With an account and sync:** plans, payments, subscriptions, loans, bills and your pay schedule are encrypted on your device (AES-GCM, with a key locked by your passphrase and by a recovery key) before they're sent. The server stores your email and sign-in, the encrypted records, and, unencrypted, each record's type, rough size, and when it changed or was deleted. It can't read what's in them, and neither can I. If you lose both the passphrase and the recovery key, the synced copy can't be recovered; what's on your devices is unaffected.
- **Imported statements never sync.** They stay on the device you imported them on.
- **What it doesn't protect against:** someone who can open your browser, or a change to the code the site serves. The code is all here.
- **Where a page can connect:** only to this site, plus the accounts server and Google's sign-in button where accounts are on. A Content Security Policy in `next.config.ts` holds browsers to that, and stops other sites from showing Stacked in a frame.
- **Your data, your file:** export your data as JSON at any time. Clearing your browser data removes it from that device, and deleting your account (`/account/delete`) removes everything on the server.
- **Analytics:** the hosted site uses Vercel Web Analytics for anonymous page-view counts only. It sets no cookies, sends no custom events, and strips query strings from URLs before sending, so no plan or payment data is ever included.

The [privacy page](https://stackedtracker.vercel.app/privacy) says the same in plain language.

## Running locally

Requires Node.js 20.9 or later.

```bash
git clone https://github.com/NikhilBoora4862/stacked.git
cd stacked
npm install
npm run dev     # http://localhost:3000
```

Accounts are off until you add a [Supabase](https://supabase.com) project, and everything else works without one. To turn them on, put its URL and publishable key in `.env.local` (never a secret or `service_role` key: the app refuses one), and run the file in `supabase/migrations` once in its SQL editor:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
# Optional: Google's own sign-in button. Without it, Google sign-in goes through a full page.
NEXT_PUBLIC_GOOGLE_CLIENT_ID=....apps.googleusercontent.com
```

Other scripts:

```bash
npm test        # run the test suite
npm run lint    # ESLint
npm run build   # production build
npm run report:js   # first-load JavaScript per route, gzipped (after a build)
```

## Disclaimer

Stacked is not financial advice. It isn't affiliated with or endorsed by any Buy Now, Pay Later provider. Provider names are used only to identify plans.

## License

Stacked is released under the [MIT License](LICENSE).

The word lists that check sync passphrases come with zxcvbn-ts, also MIT. Everyday words are from [OpenSubtitles 2024](https://opus.nlpl.eu/datasets/OpenSubtitles) through OPUS ([ODC-BY](https://opendatacommons.org/licenses/by/1-0/)), credited to the subtitles' contributors and rights holders. Passphrase words are from the [EFF](https://www.eff.org/deeplinks/2016/07/new-wordlists-random-passphrases) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), and leaked passwords from [Mark Burnett's release](https://medium.com/xato-security/today-i-am-releasing-ten-million-passwords-b6278bbe7495).
