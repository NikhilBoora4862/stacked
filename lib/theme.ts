/*
 * Light, dark, or the device's setting. The choice is saved in localStorage
 * under THEME_KEY; "system" (the default) follows prefers-color-scheme. The
 * resolved theme is set on <html> as data-theme="light" | "dark", which the
 * tokens in app/globals.css key off.
 *
 * THEME_SCRIPT runs inline in the document head before first paint, so a
 * saved choice never flashes the other theme. Pure helpers below are what
 * React uses after that, and what the tests check the script against.
 *
 * On an iPhone's home screen the status bar follows the theme too: dark is
 * "black-translucent" (the page runs under the bar, white text), light is
 * "default" (a solid light bar with dark text; the page starts below it).
 * iOS reads the tag when the app opens, so a change in Settings shows the
 * next time it's opened. The head script marks <html data-status-bar> with
 * the style this launch opened with, and the top padding keys off that
 * (--safe-top in app/globals.css), not off the theme.
 */

export const THEME_KEY = "stacked:theme";

export type ThemePreference = "system" | "light" | "dark";
export type Theme = "light" | "dark";

export const THEME_PREFERENCES: readonly ThemePreference[] = [
  "system",
  "light",
  "dark",
];

/** The page colour per theme, for the browser toolbar (meta theme-color). */
export const THEME_PAGE_COLOR: Record<Theme, string> = {
  light: "#f6f5f2",
  dark: "#0a0a0b",
};

/** The iPhone home-screen status bar per theme. */
export type StatusBarStyle = "black-translucent" | "default";
export const STATUS_BAR_STYLE: Record<Theme, StatusBarStyle> = {
  light: "default",
  dark: "black-translucent",
};
export const STATUS_BAR_META = "apple-mobile-web-app-status-bar-style";
/** Where the head script keeps the launch's style, for restoreStatusBarMark. */
const STATUS_BAR_LAUNCH_KEY = "__stackedStatusBar";

/**
 * Opened from the home screen on an iPhone or iPad: the only place the
 * status bar tag does anything. `navigator.standalone` exists only on iOS.
 */
export function isIosHomeScreenApp(
  nav: { standalone?: unknown } | undefined = typeof navigator === "undefined"
    ? undefined
    : (navigator as { standalone?: unknown }),
): boolean {
  return nav?.standalone === true;
}

/** Under the theme switch, in the installed app on iOS only. */
export const STATUS_BAR_NOTE = "The status bar updates the next time you open Stacked.";

/** A stored value as a preference: anything unknown or missing is "system". */
export function parseThemePreference(raw: unknown): ThemePreference {
  return raw === "light" || raw === "dark" ? raw : "system";
}

/** The theme to show: the choice, or the device's when it's "system". */
export function resolveTheme(
  preference: ThemePreference,
  systemDark: boolean,
): Theme {
  if (preference === "system") return systemDark ? "dark" : "light";
  return preference;
}

/** Where the choice lives. localStorage in the browser. */
export interface ThemeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStorage(): ThemeStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // storage blocked
  }
}

/** The saved choice. "system" when nothing is saved or storage is blocked. */
export function readThemePreference(
  storage: ThemeStorage | null = browserStorage(),
): ThemePreference {
  try {
    return parseThemePreference(storage?.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

/**
 * Saves the choice. "system" removes the key, so the default needs no
 * storage at all. A blocked or full storage is ignored: the theme still
 * changes for this page.
 */
export function saveThemePreference(
  preference: ThemePreference,
  storage: ThemeStorage | null = browserStorage(),
): void {
  try {
    if (preference === "system") storage?.removeItem(THEME_KEY);
    else storage?.setItem(THEME_KEY, preference);
  } catch {
    // Storage blocked or full.
  }
}

/** The device prefers dark. False outside the browser. */
export function systemPrefersDark(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

/**
 * Puts `theme` on the document: data-theme and color-scheme on <html>, the
 * browser toolbar colour, and the iOS status bar tag (read at the next
 * launch). data-status-bar stays as it is: it's the bar this launch has.
 */
export function applyTheme(theme: Theme, doc: Document = document): void {
  const root = doc.documentElement;
  root.setAttribute("data-theme", theme);
  root.style.colorScheme = theme;
  for (const meta of doc.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute("content", THEME_PAGE_COLOR[theme]);
  }
  for (const meta of doc.querySelectorAll(`meta[name="${STATUS_BAR_META}"]`)) {
    meta.setAttribute("content", STATUS_BAR_STYLE[theme]);
  }
}

/**
 * The inline head script. Same rules as the helpers above, written as plain
 * ES5 so it runs before any bundle loads. It applies the theme at once and
 * again when the DOM is parsed (the theme-color tags come after it), and
 * follows the device while the choice is "system". It adds the status bar
 * tag to <head> itself (one tag, which React doesn't render, so nothing
 * moves or resets it) and keeps it set. In the iOS home-screen app it also
 * marks data-status-bar, once: the bar this launch opened with, which
 * later changes don't alter.
 */
export const THEME_SCRIPT = `(function(){var d=document,r=d.documentElement,m;try{m=window.matchMedia("(prefers-color-scheme: dark)")}catch(e){}function p(){try{var v=localStorage.getItem(${JSON.stringify(THEME_KEY)});return v==="light"||v==="dark"?v:"system"}catch(e){return"system"}}function s(t){return t==="dark"?${JSON.stringify(STATUS_BAR_STYLE.dark)}:${JSON.stringify(STATUS_BAR_STYLE.light)}}function a(){var c=p(),t=c==="system"?(m&&m.matches?"dark":"light"):c,n,i;r.setAttribute("data-theme",t);r.style.colorScheme=t;n=d.querySelectorAll('meta[name="theme-color"]');for(i=0;i<n.length;i++)n[i].setAttribute("content",t==="dark"?${JSON.stringify(THEME_PAGE_COLOR.dark)}:${JSON.stringify(THEME_PAGE_COLOR.light)});n=d.querySelector('meta[name="${STATUS_BAR_META}"]');if(!n&&d.head){n=d.createElement("meta");n.setAttribute("name",${JSON.stringify(STATUS_BAR_META)});d.head.appendChild(n)}if(n)n.setAttribute("content",s(t));return t}var t=a();try{if(navigator.standalone===true){r.setAttribute("data-status-bar",s(t));window[${JSON.stringify(STATUS_BAR_LAUNCH_KEY)}]=s(t)}}catch(e){}d.addEventListener("DOMContentLoaded",a);try{m.addEventListener("change",a)}catch(e){}})()`;

/**
 * Puts data-status-bar back if something cleared it (React's development
 * remount), from what the head script saw at launch.
 */
export function restoreStatusBarMark(doc: Document = document): void {
  const launched = (doc.defaultView as unknown as Record<string, unknown> | null)?.[
    STATUS_BAR_LAUNCH_KEY
  ];
  if (launched === "default" || launched === "black-translucent") {
    doc.documentElement.setAttribute("data-status-bar", launched);
  }
}
