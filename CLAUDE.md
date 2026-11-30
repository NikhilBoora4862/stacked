# Stacked — BNPL Payment Tracker

## What this is
A web app that helps people see all their Buy Now, Pay Later plans (Afterpay, Klarna, Affirm, PayPal Pay in 4, Sezzle, Zip) in one place. Users add their plans, the app generates every upcoming payment, and shows:
- total owed across all providers
- a calendar of due dates
- weeks where payments "stack" up
- how much of their next paycheck is already spoken for

Built as the companion tool to my independent research paper on BNPL adoption among Gen Z. The core idea from the research: BNPL debt is "phantom debt" — it's split across apps, doesn't show up in one place, and people underestimate their total exposure.

## Core principles
1. **Local-first, no backend in v1.** All data lives in the browser (IndexedDB via Dexie). No accounts, no server, no database. User financial data never leaves their device. This is a feature — say so on the landing page.
2. **Money is always integer cents.** Never use floats for money. Format only at display time.
3. **Dates are ISO strings (YYYY-MM-DD)** in storage. Use date-fns for all date math. No timezone bugs: treat due dates as calendar dates, not timestamps.
4. **The schedule engine is pure and tested.** All payment-generation logic lives in `lib/schedule.ts` as pure functions with full Vitest coverage. UI never does date or money math itself.
5. **Mobile-first.** Most Gen Z users will open this on a phone.
6. **Not financial advice.** Footer disclaimer. Not affiliated with any BNPL provider; use provider names as text only, no logos.

## Stack
- Next.js (App Router) + TypeScript (strict)
- Tailwind CSS + shadcn/ui
- Dexie (IndexedDB wrapper) for storage
- date-fns for dates
- Recharts for any charts
- Vitest for tests
- Deploy: Vercel

## Data model
```ts
type Provider = 'afterpay' | 'klarna' | 'affirm' | 'paypal' | 'sezzle' | 'zip' | 'other';
type PlanType = 'pay_in_4' | 'pay_in_30' | 'monthly';

interface Plan {
  id: string;
  provider: Provider;
  merchant: string;            // "Nike", "Amazon"
  purchaseCents: number;       // total purchase price
  planType: PlanType;
  startDate: string;           // date of purchase / first payment (YYYY-MM-DD)
  installmentCount: number;    // 4 for pay_in_4, 1 for pay_in_30, 3–48 for monthly
  aprPercent?: number;         // monthly plans only; 0 allowed
  firstPaymentAtPurchase: boolean; // true for most pay_in_4
  notes?: string;
  createdAt: string;
}

interface Payment {
  id: string;
  planId: string;
  dueDate: string;             // YYYY-MM-DD
  amountCents: number;
  status: 'upcoming' | 'paid' | 'missed';
  paidAt?: string;
}

interface PaySchedule {
  frequency: 'weekly' | 'biweekly' | 'semimonthly' | 'monthly';
  nextPayDate: string;
  netPayCents: number;
}
```

## Schedule rules (lib/schedule.ts)
- **pay_in_4:** 4 equal payments, every 14 days. If `firstPaymentAtPurchase`, payment 1 is on startDate. Split cents evenly; put any remainder cents on the first payment.
- **pay_in_30:** 1 payment of the full amount, 30 days after startDate.
- **monthly:** `installmentCount` payments, one per month from startDate + 1 month. If aprPercent > 0, use standard amortization: payment = P·r / (1 − (1+r)^−n), r = APR/12. Round to cents; adjust the final payment so the total paid is exact. Also return total interest paid.
- Monthly due dates on the 29th–31st clamp to the last day of shorter months (date-fns addMonths does this).

Required functions:
- `generatePayments(plan): Payment[]`
- `totalOutstanding(payments, today): number`
- `paymentsInRange(payments, start, end): Payment[]`
- `stackedWeeks(payments, threshold = 2): { weekStart: string; payments: Payment[]; totalCents: number }[]` — weeks with 2+ payments due
- `paycheckCommitment(payments, paySchedule, today): { payDate: string; committedCents: number; percentOfPay: number }[]` — for each upcoming pay period, how much BNPL is due before the next paycheck

Every function needs tests, including edge cases: odd-cent splits, Jan 31 start dates, leap years, 0% APR, a plan fully paid off, payments marked missed.

## Milestones (build in this order, one at a time)
1. **Scaffold + schedule engine.** Project setup, data types, `lib/schedule.ts`, full test suite passing. No UI.
2. **Add/edit plans.** Form with provider presets (picking "Afterpay" defaults to pay_in_4, 4 installments, first payment at purchase). Dexie storage. List of plans. Mark payments paid.
3. **Dashboard.** Total owed, due in the next 14 days, next payment, count of active plans, stacked-week warnings.
4. **Calendar.** Month view with payments on their due dates, color-coded by provider. Tap a day to see details.
5. **Paycheck view.** User enters pay schedule; app shows % of each upcoming paycheck already committed to BNPL. This is the signature feature.
6. **Landing page + demo mode.** "Why I built this" section with key findings from my research paper and a link to it. A "Try with sample data" button that loads realistic demo plans so anyone can explore without entering their own data. Export/import data as JSON.
7. **Polish + ship.** Empty states, accessibility pass, Vercel deploy, Vercel Analytics for visitor counts (no personal data).

## Working rules for Claude
- Use plan mode before each milestone; wait for my approval before writing code.
- Run `npm test` and `npm run build` before calling a milestone done.
- Keep components small. Put logic in `lib/`, not components.
- Don't add a backend, auth, or any external API without asking me.
- After each milestone, summarize what changed in 3–5 bullets and suggest a git commit message.
