import { PROVIDERS } from "@/lib/plan-form";
import type { Provider } from "@/lib/types";
import { cn } from "@/lib/utils";

/*
 * Dot colors per provider. Color is only ever a hint: the day detail always
 * names the provider. Amber is left out because it means "stacked week".
 */
export const PROVIDER_DOT: Record<Provider, string> = {
  afterpay: "bg-emerald-500",
  klarna: "bg-pink-500",
  affirm: "bg-sky-500",
  paypal: "bg-indigo-500",
  sezzle: "bg-violet-500",
  zip: "bg-orange-500",
  other: "bg-slate-400",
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
        "inline-block size-1.5 rounded-full",
        PROVIDER_DOT[provider],
        className,
      )}
    />
  );
}

/** Legend for the providers that appear in the user's plans. */
export function ProviderLegend({ providers }: { providers: Provider[] }) {
  const shown = PROVIDERS.filter((p) => providers.includes(p.value));
  if (shown.length === 0) return null;
  return (
    <ul
      aria-label="Provider colors"
      className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
    >
      {shown.map((p) => (
        <li key={p.value} className="flex items-center gap-1.5">
          <ProviderDot provider={p.value} className="size-2" />
          {p.label}
        </li>
      ))}
    </ul>
  );
}
