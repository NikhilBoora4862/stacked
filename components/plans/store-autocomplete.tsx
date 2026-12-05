"use client";

import { Autocomplete } from "@base-ui/react/autocomplete";
import { useMemo } from "react";
import { INPUT_CLASS } from "@/components/ui/input";
import { usePlans } from "@/lib/hooks";
import { storeSuggestions } from "@/lib/stores";
import { cn } from "@/lib/utils";
import type { StoreFieldProps } from "./store-field";

/**
 * The plan form's Store field: a combobox that takes any text and, as you
 * type, suggests the stores you've used before and common ones
 * (lib/stores.ts). Base UI's Autocomplete gives it the combobox role,
 * aria-activedescendant and the keys: Down and Up move through the
 * suggestions, Enter takes one, Escape closes the list and keeps what you
 * typed, Tab moves on. The list opens from the field (origin-aware) and
 * only when there's something to suggest. Loaded after the page is up
 * (see store-field.tsx), so it isn't part of the form's first load.
 */
export function StoreAutocomplete({
  id,
  value,
  onChange,
  invalid,
  describedBy,
}: StoreFieldProps) {
  const plans = usePlans();
  const yours = useMemo(
    () => plans?.map((p) => p.plan.merchant) ?? [],
    [plans],
  );
  const suggestions = storeSuggestions(value, yours);

  // Base UI adds a visually hidden input after the field; the wrapper keeps
  // it out of the flow, so the field is exactly as tall as its stand-in
  // (store-field.tsx) and the other fields.
  return (
    <div className="relative [&>input[aria-hidden]]:absolute">
      <Autocomplete.Root
        items={suggestions}
        filter={null}
        value={value}
        onValueChange={(next) => onChange(next)}
        mode="list"
        autoHighlight={false}
      >
        <Autocomplete.Input
          id={id}
          className={cn(INPUT_CLASS, "h-11 text-base")}
          placeholder="e.g. Nike"
          autoComplete="off"
          aria-invalid={invalid}
          aria-describedby={describedBy}
        />
        {suggestions.length > 0 && (
          <Autocomplete.Portal>
            <Autocomplete.Positioner
              sideOffset={6}
              className="z-50 outline-none"
            >
              <Autocomplete.Popup className="dialog-popup w-(--anchor-width) max-w-(--available-width) origin-(--transform-origin) rounded-xl border border-line bg-surface p-1.5 text-ink shadow-pop outline-none">
                <Autocomplete.List className="max-h-[min(18rem,var(--available-height))] overflow-y-auto overscroll-contain outline-none">
                  {(store: string) => (
                    <Autocomplete.Item
                      key={store}
                      value={store}
                      // 9px: the popup's 16px corner minus its 6px padding and 1px edge.
                      className="flex min-h-11 cursor-pointer items-center rounded-[calc(var(--radius-xl)-7px)] px-3 text-[15px] font-medium outline-none select-none data-highlighted:bg-surface-2 active:bg-active"
                    >
                      {store}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        )}
      </Autocomplete.Root>
    </div>
  );
}
