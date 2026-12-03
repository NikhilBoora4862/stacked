"use client";

import Form from "next/form";
import { usePathname, useSearchParams } from "next/navigation";
import { SearchIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

/**
 * Searches plans by store or provider: submits to /plans?q=. Shows the
 * current query while you're on the results.
 */
type Variant = "phone" | "page";

/** The phone's rounded 48px field, or the 10px-corner field on a page. */
const LABEL: Record<Variant, string> = {
  phone: "h-12 rounded-[24px] border-line px-4 focus-within:border-input-line",
  page: "h-11 rounded-lg border-input-line px-3",
};

export function SearchField({
  id,
  className,
  autoFocusOnHash = false,
  variant = "phone",
}: {
  id: string;
  className?: string;
  /** Focus the field when the URL hash is #search (the sidebar's search link). */
  autoFocusOnHash?: boolean;
  variant?: Variant;
}) {
  return (
    <SearchForm
      id={id}
      className={className}
      autoFocusOnHash={autoFocusOnHash}
      variant={variant}
    />
  );
}

function SearchForm({
  id,
  className,
  autoFocusOnHash,
  variant,
  query = "",
}: {
  id: string;
  className?: string;
  autoFocusOnHash: boolean;
  variant: Variant;
  query?: string;
}) {
  return (
    <Form action="/plans" role="search" className={cn("min-w-0", className)}>
      <label
        htmlFor={id}
        className={cn(
          "flex items-center gap-2 border bg-surface text-muted",
          LABEL[variant],
        )}
      >
        <SearchIcon size={18} />
        <span className="sr-only">Search plans and stores</span>
        <input
          key={query}
          id={id}
          ref={
            autoFocusOnHash
              ? (el) => {
                  if (el && window.location.hash === "#search") el.focus();
                }
              : undefined
          }
          type="search"
          name="q"
          defaultValue={query}
          // Shorter on the phone row, which shares its width with the bell
          // and the Settings gear. The label says it in full.
          placeholder={variant === "phone" ? "Search plans" : "Search plans and stores"}
          autoComplete="off"
          className="w-full min-w-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted"
        />
      </label>
    </Form>
  );
}

/** Same field, filled in with ?q= when on /plans. Needs a Suspense boundary. */
export function SearchFieldWithQuery(props: {
  id: string;
  className?: string;
  autoFocusOnHash?: boolean;
  variant?: Variant;
}) {
  const pathname = usePathname();
  const q = useSearchParams().get("q") ?? "";
  return (
    <SearchForm
      {...props}
      autoFocusOnHash={props.autoFocusOnHash ?? false}
      variant={props.variant ?? "phone"}
      query={pathname === "/plans" ? q : ""}
    />
  );
}
