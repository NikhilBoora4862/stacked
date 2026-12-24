import { providerLabel } from "./plan-form";
import type { Plan } from "./types";

/*
 * The command palette (Cmd/Ctrl+K): what it lists, how typing filters it,
 * and how the arrow keys move. Pure, so it's tested without a DOM.
 */

export type PaletteGroup = "Go to" | "Actions" | "Plans";

export type PaletteAction =
  | "shortcuts"
  | "theme-system"
  | "theme-light"
  | "theme-dark"
  | "exit-sample-data";

export interface PaletteItem {
  id: string;
  group: PaletteGroup;
  label: string;
  /** Shown muted after the label (a plan's provider). */
  detail?: string;
  /** Extra words that match ("home" for Dashboard). */
  keywords?: string;
  /** Where Enter goes, or an action the palette runs. */
  href?: string;
  action?: PaletteAction;
  /** A key that does the same from anywhere ("N"). */
  shortcut?: string;
}

const PAGES: PaletteItem[] = [
  { id: "page-home", group: "Go to", label: "Dashboard", keywords: "home overview total", href: "/" },
  { id: "page-plans", group: "Go to", label: "Plans", keywords: "list search", href: "/plans" },
  { id: "page-calendar", group: "Go to", label: "Calendar", keywords: "month due dates", href: "/calendar" },
  { id: "page-paycheck", group: "Go to", label: "Paycheck", keywords: "pay schedule paychecks", href: "/paycheck" },
  { id: "page-subscriptions", group: "Go to", label: "Subscriptions", keywords: "recurring trials renewals streaming", href: "/subscriptions" },
  { id: "page-loans", group: "Go to", label: "Loans", keywords: "mortgage car student credit card bills debt payoff rent", href: "/loans" },
  { id: "page-settings", group: "Go to", label: "Settings", keywords: "preferences appearance theme", href: "/settings" },
  { id: "page-account", group: "Go to", label: "Account", keywords: "sign in log in login sign up sign out password email", href: "/account" },
  { id: "page-data", group: "Go to", label: "Your data", keywords: "backup", href: "/data" },
  { id: "page-about", group: "Go to", label: "About", keywords: "research why", href: "/about" },
  { id: "page-privacy", group: "Go to", label: "Privacy", keywords: "policy server encryption", href: "/privacy" },
];

const ACTIONS: PaletteItem[] = [
  { id: "add-plan", group: "Actions", label: "Add plan", keywords: "new create purchase", href: "/plans/new", shortcut: "N" },
  { id: "check", group: "Actions", label: "Can I afford it?", keywords: "afford try preview what if purchase simulate", href: "/check" },
  { id: "add-subscription", group: "Actions", label: "Add subscription", keywords: "new recurring trial", href: "/subscriptions?add=1" },
  { id: "add-loan", group: "Actions", label: "Add a loan", keywords: "new mortgage car student personal credit card debt", href: "/loans?add=1" },
  { id: "add-bill", group: "Actions", label: "Add a bill", keywords: "new rent electric insurance phone", href: "/loans?add=bill" },
  { id: "import-statement", group: "Actions", label: "Import a statement", keywords: "bank card csv transactions subscriptions charges fees", href: "/import" },
  { id: "export", group: "Actions", label: "Export data", keywords: "backup download json", href: "/data" },
  { id: "import", group: "Actions", label: "Import data", keywords: "restore upload json", href: "/data" },
  { id: "pay-schedule", group: "Actions", label: "Edit pay schedule", keywords: "paycheck net pay salary", href: "/paycheck" },
  { id: "shortcuts", group: "Actions", label: "Keyboard shortcuts", keywords: "keys help", action: "shortcuts", shortcut: "?" },
  { id: "theme-system", group: "Actions", label: "Theme: System", keywords: "appearance device automatic", action: "theme-system" },
  { id: "theme-light", group: "Actions", label: "Theme: Light", keywords: "appearance light mode", action: "theme-light" },
  { id: "theme-dark", group: "Actions", label: "Theme: Dark", keywords: "appearance dark mode night", action: "theme-dark" },
];

const EXIT_SAMPLE_DATA: PaletteItem = {
  id: "exit-sample-data",
  group: "Actions",
  label: "Exit sample data",
  keywords: "demo leave quit",
  action: "exit-sample-data",
};

/**
 * Pages, actions, then every plan (by store), in that order. Exit sample
 * data is listed only while sample data is on.
 */
export function paletteItems(
  plans: Pick<Plan, "id" | "merchant" | "provider">[],
  { sampleData = false }: { sampleData?: boolean } = {},
): PaletteItem[] {
  const planItems = [...plans]
    .sort((a, b) => a.merchant.localeCompare(b.merchant))
    .map(
      (p): PaletteItem => ({
        id: `plan-${p.id}`,
        group: "Plans",
        label: p.merchant,
        detail: providerLabel(p.provider),
        href: `/plans/view?id=${encodeURIComponent(p.id)}`,
      }),
    );
  const actions = sampleData ? [EXIT_SAMPLE_DATA, ...ACTIONS] : ACTIONS;
  return [...PAGES, ...actions, ...planItems];
}

/** Lower case, without accents. */
function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Items matching every word of `query` (in the label, detail or keywords,
 * ignoring case and accents). Labels that start with the query come first;
 * otherwise the incoming order holds. An empty query lists everything.
 */
export function filterPalette(items: PaletteItem[], query: string): PaletteItem[] {
  const q = fold(query);
  const words = q.split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;
  const matches = items.filter((item) => {
    const text = fold(`${item.label} ${item.detail ?? ""} ${item.keywords ?? ""}`);
    return words.every((w) => text.includes(w));
  });
  const starts = (i: PaletteItem) => (fold(i.label).startsWith(q) ? 0 : 1);
  return matches
    .map((item, i) => ({ item, i }))
    .sort((a, b) => starts(a.item) - starts(b.item) || a.i - b.i)
    .map(({ item }) => item);
}

/**
 * The highlighted row after a key: ArrowDown/ArrowUp wrap around,
 * Home/End jump. null for any other key. -1 when the list is empty.
 */
export function moveActive(key: string, index: number, count: number): number | null {
  if (count === 0) return ["ArrowDown", "ArrowUp", "Home", "End"].includes(key) ? -1 : null;
  switch (key) {
    case "ArrowDown":
      return (index + 1) % count;
    case "ArrowUp":
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/** Every keyboard shortcut, for the "?" dialog. */
export const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["⌘", "K"], label: "Open the command palette (Ctrl+K on Windows)" },
  { keys: ["N"], label: "Add a plan" },
  { keys: ["?"], label: "Show these shortcuts" },
  { keys: ["⌘", "Z"], label: "Undo, while an Undo message is showing (Ctrl+Z on Windows)" },
  { keys: ["↑", "↓"], label: "Move in the palette, or between calendar days" },
  { keys: ["Esc"], label: "Close a dialog, popover or the palette" },
];
