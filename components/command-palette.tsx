"use client";

import { Dialog } from "@base-ui/react/dialog";
import { SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { usePlans } from "@/lib/hooks";
import {
  isBareKey,
  isPaletteShortcut,
  isTypingTarget,
} from "@/lib/keyboard";
import {
  filterPalette,
  moveActive,
  paletteItems,
  SHORTCUTS,
  type PaletteGroup,
  type PaletteItem,
} from "@/lib/palette";
import { cn } from "@/lib/utils";
import { navigateWithTransition } from "./page-transitions";
import { exitSampleData, useSampleData } from "./use-sample-data";
import { setThemePreference } from "./use-theme";

const BACKDROP =
  "dialog-backdrop fixed inset-0 z-50 bg-black/30 supports-backdrop-filter:backdrop-blur-xs";
const POPUP =
  "fixed left-1/2 z-50 w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl border border-line bg-popover text-popover-foreground shadow-[0_1px_2px_rgba(22,24,29,0.06),0_24px_48px_-12px_rgba(22,24,29,0.3)] outline-none dialog-popup";

/** True while some other dialog (a confirm, a sheet) has the page. */
function anotherDialogOpen(): boolean {
  return !!document.querySelector(
    "[role=dialog][data-open], [role=alertdialog][data-open]",
  );
}

/**
 * Keyboard shortcuts for the whole app, and the dialogs they open:
 * Cmd/Ctrl+K the command palette, N Add plan, ? the list of shortcuts.
 * N and ? never fire while typing in a field or with a dialog open.
 */
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (isPaletteShortcut(e)) {
        e.preventDefault();
        setHelpOpen(false);
        setOpen((o) => !o);
        return;
      }
      if (isTypingTarget(e.target as HTMLElement) || anotherDialogOpen()) return;
      if (isBareKey(e, "n")) {
        e.preventDefault();
        navigateWithTransition("/plans/new", router);
      } else if (isBareKey(e, "?")) {
        e.preventDefault();
        setHelpOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  function run(item: PaletteItem) {
    setOpen(false);
    if (item.action === "shortcuts") setHelpOpen(true);
    else if (item.action === "theme-system") setThemePreference("system");
    else if (item.action === "theme-light") setThemePreference("light");
    else if (item.action === "theme-dark") setThemePreference("dark");
    else if (item.action === "exit-sample-data") void exitSampleData();
    else if (item.href) navigateWithTransition(item.href, router);
  }

  return (
    <>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className={BACKDROP} />
          <Dialog.Popup
            // The palette opens from 96% (palette-popup), other dialogs from 95%.
            className={cn(POPUP, "palette-popup top-[12vh] max-w-lg overflow-hidden")}
          >
            <Dialog.Title className="sr-only">Command palette</Dialog.Title>
            <PaletteBody onRun={run} />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={helpOpen} onOpenChange={setHelpOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className={BACKDROP} />
          <Dialog.Popup className={cn(POPUP, "top-1/2 max-w-sm -translate-y-1/2 p-5")}>
            <Dialog.Title className="text-[17px] font-bold">
              Keyboard shortcuts
            </Dialog.Title>
            <dl className="mt-3 divide-y divide-line text-sm">
              {SHORTCUTS.map((s) => (
                <div key={s.label} className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-muted">{s.label}</dt>
                  <dd className="flex shrink-0 gap-1">
                    {s.keys.map((k) => (
                      <kbd
                        key={k}
                        className="grid h-6 min-w-6 place-items-center rounded-md border border-line-2 bg-surface-2 px-1.5 font-sans text-xs font-semibold text-ink"
                      >
                        {k}
                      </kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            <Dialog.Close className="press mt-4 h-11 w-full rounded-lg border border-line-2 bg-surface text-sm font-semibold hover:bg-surface-2">
              Done
            </Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

const GROUPS: PaletteGroup[] = ["Go to", "Actions", "Plans"];

/** The search field and results. Only mounted while the palette is open. */
function PaletteBody({ onRun }: { onRun: (item: PaletteItem) => void }) {
  const plans = usePlans();
  const sampleData = useSampleData() === "on";
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();

  const items = filterPalette(
    paletteItems(
      (plans ?? []).map((p) => p.plan),
      { sampleData },
    ),
    query,
  );
  const current = Math.min(active, items.length - 1);
  const optionId = (item: PaletteItem) => `${listId}-${item.id}`;
  const activeItem = current >= 0 ? items[current] : undefined;

  // Keep the highlighted row in view as the arrows move it.
  useEffect(() => {
    if (!activeItem) return;
    document
      .getElementById(`${listId}-${activeItem.id}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeItem, listId]);

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (activeItem) onRun(activeItem);
      return;
    }
    // Home/End stay with the text field; the arrows move the highlight.
    if (e.key === "Home" || e.key === "End") return;
    const next = moveActive(e.key, current, items.length);
    if (next === null) return;
    e.preventDefault();
    setActive(next);
  }

  return (
    <>
      <div className="flex items-center gap-2.5 border-b border-line px-4">
        <SearchIcon aria-hidden className="size-4 shrink-0 text-muted" />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeItem ? optionId(activeItem) : undefined}
          aria-label="Search pages, actions and plans"
          placeholder="Search pages, actions and plans"
          className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
        <kbd className="hidden rounded-md border border-line-2 bg-surface-2 px-1.5 py-0.5 font-sans text-[11px] font-semibold text-muted sm:block">
          Esc
        </kbd>
      </div>

      <p className="sr-only" aria-live="polite">
        {items.length} {items.length === 1 ? "result" : "results"}
      </p>

      <ul
        id={listId}
        role="listbox"
        aria-label="Results"
        className="max-h-[min(60vh,24rem)] overflow-y-auto p-1.5"
      >
        {items.length === 0 && (
          <li role="presentation" className="px-3 py-6 text-center text-sm text-muted">
            Nothing matches “{query.trim()}”.
          </li>
        )}
        {GROUPS.map((group) => {
          const inGroup = items.filter((i) => i.group === group);
          if (inGroup.length === 0) return null;
          return (
            // Keyed by the search, so each new set of results fades in.
            <li
              key={`${group}:${query.trim()}`}
              role="presentation"
              className="swap-in"
            >
              <p
                id={`${listId}-${group}`}
                className="px-3 pt-2 pb-1 text-xs font-semibold text-muted"
              >
                {group}
              </p>
              <ul role="group" aria-labelledby={`${listId}-${group}`}>
                {inGroup.map((item) => {
                  const selected = item === activeItem;
                  return (
                    <li
                      key={item.id}
                      id={optionId(item)}
                      role="option"
                      aria-selected={selected}
                      onPointerMove={() => setActive(items.indexOf(item))}
                      onClick={() => onRun(item)}
                      className={cn(
                        "flex h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-sm transition-colors duration-(--motion-fast) ease-motion",
                        selected && "bg-surface-2",
                      )}
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-semibold">{item.label}</span>
                        {item.detail && (
                          <span className="ml-2 text-muted">{item.detail}</span>
                        )}
                      </span>
                      {item.shortcut && (
                        <kbd className="rounded-md border border-line-2 bg-surface px-1.5 py-0.5 font-sans text-[11px] font-semibold text-muted">
                          {item.shortcut}
                        </kbd>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
    </>
  );
}
