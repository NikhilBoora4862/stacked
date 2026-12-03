import { moneyParts } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * A big amount with its cents smaller and raised: $1,740¹⁵. For headline
 * numbers only (stat tiles, total owed, a plan's total); everywhere else
 * prints formatCents. Screen readers get the plain amount, "$1,740.15".
 *
 * The cents are lifted with `position: relative`, not `vertical-align`, so
 * the line box (and the layout) is the same as plain text.
 */
export function Money({
  cents,
  signed = false,
  className,
}: {
  cents: number;
  /** Show a minus sign for negative amounts (formatSignedCents). */
  signed?: boolean;
  className?: string;
}) {
  const p = moneyParts(cents, { signed });
  return (
    <span className={cn("whitespace-nowrap", className)}>
      <span className="sr-only">{p.text}</span>
      <span aria-hidden>
        {p.sign}
        {p.whole}
        <MoneyCents>{p.cents}</MoneyCents>
      </span>
    </span>
  );
}

/** The raised cents: 55% size, top aligned near the digits' cap height. */
export function MoneyCents({ children }: { children: React.ReactNode }) {
  return (
    <span className="relative -top-[0.6em] ml-[0.05em] inline-block text-[0.55em] leading-none tracking-normal">
      {children}
    </span>
  );
}
