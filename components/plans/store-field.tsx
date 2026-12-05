"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { whenIdle } from "@/components/lazy";
import { INPUT_CLASS } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface StoreFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  describedBy?: string;
}

type Autocomplete = ComponentType<StoreFieldProps>;

/** Loaded once per tab; later forms get it straight away. */
let loaded: Autocomplete | null = null;
const load = () =>
  import("./store-autocomplete").then((m) => (loaded = m.StoreAutocomplete));

/**
 * The plan form's Store field. The combobox (store-autocomplete.tsx, Base
 * UI's Autocomplete and its positioning) loads when the browser is idle
 * after the page is up, or as soon as the field is focused, so it isn't
 * part of the form's first-load JavaScript. Until then it's the same input,
 * same size and same value, so nothing moves when it swaps; if the field
 * has focus at that moment it keeps it, with the caret where it was.
 */
export function StoreField(props: StoreFieldProps) {
  const [Loaded, setLoaded] = useState<Autocomplete | null>(() => loaded);
  const handoff = useRef<{ start: number | null; end: number | null } | null>(
    null,
  );

  const start = useRef<() => void>(() => {});
  useEffect(() => {
    if (Loaded) return;
    let live = true;
    let begun = false;
    start.current = () => {
      if (begun) return;
      begun = true;
      void load().then((component) => {
        if (!live) return;
        const active = document.activeElement;
        handoff.current =
          active instanceof HTMLInputElement && active.id === props.id
            ? { start: active.selectionStart, end: active.selectionEnd }
            : null;
        setLoaded(() => component);
      });
    };
    const stop = whenIdle(() => start.current());
    return () => {
      live = false;
      stop();
    };
  }, [Loaded, props.id]);

  useEffect(() => {
    const caret = handoff.current;
    if (!Loaded || !caret) return;
    handoff.current = null;
    const input = document.getElementById(props.id);
    if (!(input instanceof HTMLInputElement)) return;
    input.focus();
    input.setSelectionRange(caret.start, caret.end);
  }, [Loaded, props.id]);

  if (Loaded) return <Loaded {...props} />;
  return (
    <div className="relative">
      <input
        id={props.id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        onFocus={() => start.current()}
        className={cn(INPUT_CLASS, "h-11 text-base")}
        placeholder="e.g. Nike"
        autoComplete="off"
        aria-invalid={props.invalid}
        aria-describedby={props.describedBy}
      />
    </div>
  );
}
