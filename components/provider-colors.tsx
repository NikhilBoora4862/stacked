import { PROVIDERS } from "@/lib/plan-form";
import type { Provider } from "@/lib/types";
import { cn } from "@/lib/utils";

/*
 * Swatch colour per provider (tokens in globals.css, table in DESIGN.md).
 * Light mode runs light to dark, so providers differ by lightness as well as
 * hue. Colour is only ever a hint: the provider's name is always shown or
 * announced next to it. Amber is left out because it means "stacked week".
 */
export const PROVIDER_BG: Record<Provider, string> = {
  afterpay: "bg-provider-afterpay",
  klarna: "bg-provider-klarna",
  affirm: "bg-provider-affirm",
  paypal: "bg-provider-paypal",
  sezzle: "bg-provider-sezzle",
  zip: "bg-provider-zip",
  other: "bg-provider-other",
};

export function ProviderDot({
  provider,
  className,
}: {
  provider: Provider;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-1.5 shrink-0 rounded-full",
        PROVIDER_BG[provider],
        className,
      )}
    />
  );
}

/** A loan payment, card payment or bill: a neutral square, not a provider. */
export function LoanDot({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-1.5 shrink-0 bg-flow-loans", className)}
    />
  );
}

/** Legend for the providers in the user's plans, and loans and bills. */
export function ProviderLegend({
  providers,
  loans = false,
}: {
  providers: Provider[];
  loans?: boolean;
}) {
  const shown = PROVIDERS.filter((p) => providers.includes(p.value));
  if (shown.length === 0 && !loans) return null;
  return (
    <ul
      aria-label="Provider colors"
      className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
    >
      {shown.map((p) => (
        <li key={p.value} className="flex items-center gap-1.5">
          <ProviderDot provider={p.value} className="size-2" />
          {p.label}
        </li>
      ))}
      {loans && (
        <li className="flex items-center gap-1.5">
          <LoanDot className="size-2" />
          Loans and bills
        </li>
      )}
    </ul>
  );
}
