"use client";

import { XIcon } from "lucide-react";
import Form from "next/form";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { SearchIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

/**
 * Searches plans by store or provider: submits to /plans?q=. Shows the
 * current query while you're on the results.
 */
type Variant = "phone" | "page";

/**
 * The phone's rounded 48px field, or the 10px-corner field on a page. The
 * focus ring grows as on every field (.field); the clear button sits in
 * the end padding.
 */
const LABEL: Record<Variant, string> = {
  phone: "h-12 rounded-[24px] border-line pl-4 pr-1",
  page: "h-11 rounded-lg border-input-line pl-3 pr-0",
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
          "field flex items-center gap-2 border bg-surface text-muted has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring",
          LABEL[variant],
        )}
      >
        <SearchIcon size={18} className="shrink-0" />
        <span className="sr-only">Search plans and stores</span>
        <SearchInput
          key={query}
          id={id}
          query={query}
          autoFocusOnHash={autoFocusOnHash}
          variant={variant}
        />
      </label>
    </Form>
  );
}

/**
 * The input, and a clear button that pops in once there's text (the
 * browser's own clear button is hidden, so there's one, the same
 * everywhere). Clearing keeps focus in the field.
 */
function SearchInput({
  id,
  query,
  autoFocusOnHash,
  variant,
}: {
  id: string;
  query: string;
  autoFocusOnHash: boolean;
  variant: Variant;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  const [hasText, setHasText] = useState(query !== "");
  return (
    <>
      <input
        id={id}
        ref={(el) => {
          input.current = el;
          if (el && autoFocusOnHash && window.location.hash === "#search") {
            el.focus();
          }
        }}
        type="search"
        name="q"
        defaultValue={query}
        onInput={(e) => setHasText(e.currentTarget.value !== "")}
        // Shorter on the phone row, which shares its width with the bell
        // and the Settings gear. The label says it in full.
        placeholder={variant === "phone" ? "Search plans" : "Search plans and stores"}
        autoComplete="off"
        className="w-full min-w-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:appearance-none"
      />
      {hasText ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            if (input.current) {
              input.current.value = "";
              input.current.focus();
            }
            setHasText(false);
          }}
          className="press pop-in grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-ink"
        >
          <XIcon className="size-4" strokeWidth={2.2} aria-hidden />
        </button>
      ) : (
        // Holds the end padding while there's no button.
        <span aria-hidden className="w-3 shrink-0" />
      )}
    </>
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
