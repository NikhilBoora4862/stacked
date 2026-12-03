import type { CSSProperties } from "react";
import type { Provider } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The store's first letter on its provider's tinted pair (globals.css). */
export function avatarColors(provider: Provider): CSSProperties {
  return {
    backgroundColor: `var(--avatar-${provider}-bg)`,
    color: `var(--avatar-${provider}-fg)`,
  };
}

export function storeInitial(merchant: string): string {
  const [first = "?"] = Array.from(merchant.trim());
  return first.toUpperCase();
}

/**
 * A store's avatar. Decorative: the store's name is always written next to
 * it. Size, corners and type come from the caller: 12px corners on desktop,
 * round on the phone layout (see DESIGN.md).
 */
export function StoreAvatar({
  merchant,
  provider,
  className,
  morph = false,
}: {
  merchant: string;
  provider: Provider;
  className?: string;
  /** Moves into the plan page's avatar when its card is opened (PlanLink). */
  morph?: boolean;
}) {
  return (
    <span
      aria-hidden
      data-morph={morph ? "avatar" : undefined}
      style={avatarColors(provider)}
      className={cn("grid shrink-0 place-items-center select-none", className)}
    >
      {storeInitial(merchant)}
    </span>
  );
}
