"use client";

import Form from "next/form";
import { usePathname, useSearchParams } from "next/navigation";
import { SearchIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

/**
 * Searches plans by store or provider: submits to /plans?q=. Shows the
 * current query while you're on the results.
 */
export function SearchField({
  id,
  className,
  autoFocusOnHash = false,
}: {
  id: string;
  className?: string;
  /** Focus the field when the URL hash is #search (the sidebar's search link). */
  autoFocusOnHash?: boolean;
}) {
  return (
    <SearchForm
      id={id}
      className={className}
      autoFocusOnHash={autoFocusOnHash}
    />
  );
}

function SearchForm({
  id,
  className,
  autoFocusOnHash,
  query = "",
}: {
  id: string;
  className?: string;
  autoFocusOnHash: boolean;
  query?: string;
}) {
  return (
    <Form action="/plans" role="search" className={cn("min-w-0", className)}>
      <label
        htmlFor={id}
        className="flex h-12 items-center gap-2 rounded-[24px] border border-line bg-surface px-4 text-muted focus-within:border-input-line"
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
          placeholder="Search plans and stores"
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
}) {
  const pathname = usePathname();
  const q = useSearchParams().get("q") ?? "";
  return (
    <SearchForm
      {...props}
      autoFocusOnHash={props.autoFocusOnHash ?? false}
      query={pathname === "/plans" ? q : ""}
    />
  );
}
