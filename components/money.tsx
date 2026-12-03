"use client";

import { moneyParts, type MoneyParts } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useCountUp } from "./use-count-up";

/**
 * A big amount with its cents smaller and raised: $1,740¹⁵. For headline
 * numbers only (stat tiles, total owed, a plan's total); everywhere else
 * prints formatCents. Screen readers get the plain, final amount
 * ("$1,740.15"), never the animated digits.
 *
 * `countUp`: when the amount changes, count from the old value to the new
 * one (see useCountUp). Pass a key to remember the last value across pages.
 */
export function Money({
  cents,
  signed = false,
  countUp,
  className,
}: {
  cents: number;
  /** Show a minus sign for negative amounts (formatSignedCents). */
  signed?: boolean;
  countUp?: string | true;
  className?: string;
}) {
  if (countUp) {
    return (
      <CountingMoney
        cents={cents}
        signed={signed}
        memoryKey={countUp === true ? undefined : countUp}
        className={className}
      />
    );
  }
  const parts = moneyParts(cents, { signed });
  return <MoneyView shown={parts} label={parts.text} className={className} />;
}

function CountingMoney({
  cents,
  signed,
  memoryKey,
  className,
}: {
  cents: number;
  signed: boolean;
  memoryKey?: string;
  className?: string;
}) {
  const shown = useCountUp(cents, memoryKey);
  return (
    <MoneyView
      shown={moneyParts(shown, { signed })}
      label={moneyParts(cents, { signed }).text}
      className={className}
    />
  );
}

function MoneyView({
  shown,
  label,
  className,
}: {
  shown: MoneyParts;
  label: string;
  className?: string;
}) {
  return (
    <span className={cn("whitespace-nowrap", className)}>
      <span className="sr-only">{label}</span>
      <span aria-hidden>
        {shown.sign}
        {shown.whole}
        <MoneyCents>{shown.cents}</MoneyCents>
      </span>
    </span>
  );
}

/**
 * The raised cents: 55% size, lifted with `position: relative` (not
 * `vertical-align`) so the line box, and the layout, stay the same.
 */
export function MoneyCents({ children }: { children: React.ReactNode }) {
  return (
    <span className="relative -top-[0.6em] ml-[0.05em] inline-block text-[0.55em] leading-none tracking-normal">
      {children}
    </span>
  );
}
