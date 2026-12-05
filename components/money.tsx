"use client";

import { moneyParts, type MoneyParts } from "@/lib/money";
import { cn } from "@/lib/utils";
import { TextMorph } from "./ui/text-morph";
import { RollingChars, useRollFrom } from "./rolling";
import { useCountUp } from "./use-count-up";

/**
 * A big amount with its cents smaller and raised: $1,740¹⁵. For headline
 * numbers only (stat tiles, total owed, a plan's total); everywhere else
 * prints formatCents. Screen readers get the plain, final amount
 * ("$1,740.15"), never the animated digits.
 *
 * `countUp`: when the amount changes, count from the old value to the new
 * one (see useCountUp). `roll`: only the digits that changed roll, odometer
 * style, and screen readers hear the final value (polite live region).
 * `morph`: the old amount blurs out as the new one comes into focus (Text
 * Morph), for the headline totals. Pass a key to any of them to remember the
 * last value across pages.
 */
export function Money({
  cents,
  signed = false,
  countUp,
  roll,
  morph,
  className,
}: {
  cents: number;
  /** Show a minus sign for negative amounts (formatSignedCents). */
  signed?: boolean;
  countUp?: string | true;
  roll?: string | true;
  morph?: string | true;
  className?: string;
}) {
  if (morph) {
    return (
      <MorphingMoney
        cents={cents}
        signed={signed}
        memoryKey={morph === true ? undefined : morph}
        className={className}
      />
    );
  }
  if (roll) {
    return (
      <RollingMoney
        cents={cents}
        signed={signed}
        memoryKey={roll === true ? undefined : roll}
        className={className}
      />
    );
  }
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

function RollingMoney({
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
  const { from, version } = useRollFrom(cents, memoryKey);
  const now = moneyParts(cents, { signed });
  const before = from === undefined ? undefined : moneyParts(from, { signed });
  // Both parts roll the way the whole amount moved.
  const direction = from === undefined || cents >= from ? "up" : "down";
  return (
    <span className={cn("whitespace-nowrap", className)}>
      <span className="sr-only" aria-live="polite">
        {now.text}
      </span>
      <span aria-hidden>
        {now.sign}
        <RollingChars
          prev={before?.whole}
          next={now.whole}
          version={version}
          direction={direction}
        />
        <MoneyCents>
          <RollingChars
            prev={before?.cents}
            next={now.cents}
            version={version}
            direction={direction}
          />
        </MoneyCents>
      </span>
    </span>
  );
}

function MorphingMoney({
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
  const { from, version } = useRollFrom(cents, memoryKey);
  const now = moneyParts(cents, { signed });
  return (
    <span className={cn("whitespace-nowrap", className)}>
      <span className="sr-only" aria-live="polite">
        {now.text}
      </span>
      <TextMorph
        aria-hidden
        version={version}
        previous={from === undefined ? undefined : <Amount parts={moneyParts(from, { signed })} />}
      >
        <Amount parts={now} />
      </TextMorph>
    </span>
  );
}

function Amount({ parts }: { parts: MoneyParts }) {
  return (
    <>
      {parts.sign}
      {parts.whole}
      <MoneyCents>{parts.cents}</MoneyCents>
    </>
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
