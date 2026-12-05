/*
 * Light, dark, or the device's setting. The choice is saved in localStorage
 * under THEME_KEY; "system" (the default) follows prefers-color-scheme. The
 * resolved theme is set on <html> as data-theme="light" | "dark", which the
 * tokens in app/globals.css key off.
 *
 * THEME_SCRIPT runs inline in the document head before first paint, so a
 * saved choice never flashes the other theme. Pure helpers below are what
 * React uses after that, and what the tests check the script against.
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
  light: "#f5f5f7",
  dark: "#0a0a0b",
};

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
 * Puts `theme` on the document: data-theme and color-scheme on <html>, and
 * the browser toolbar colour.
 */
export function applyTheme(theme: Theme, doc: Document = document): void {
  const root = doc.documentElement;
  root.setAttribute("data-theme", theme);
  root.style.colorScheme = theme;
  for (const meta of doc.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute("content", THEME_PAGE_COLOR[theme]);
  }
}

/**
 * The inline head script. Same rules as the helpers above, written as plain
 * ES5 so it runs before any bundle loads. It applies the theme at once and
 * again when the DOM is parsed (the theme-color tags come after it), and
 * follows the device while the choice is "system".
 */
export const THEME_SCRIPT = `(function(){var d=document,r=d.documentElement,m;try{m=window.matchMedia("(prefers-color-scheme: dark)")}catch(e){}function p(){try{var v=localStorage.getItem(${JSON.stringify(THEME_KEY)});return v==="light"||v==="dark"?v:"system"}catch(e){return"system"}}function a(){var c=p(),t=c==="system"?(m&&m.matches?"dark":"light"):c;r.setAttribute("data-theme",t);r.style.colorScheme=t;var n=d.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<n.length;i++)n[i].setAttribute("content",t==="dark"?${JSON.stringify(THEME_PAGE_COLOR.dark)}:${JSON.stringify(THEME_PAGE_COLOR.light)})}a();d.addEventListener("DOMContentLoaded",a);try{m.addEventListener("change",a)}catch(e){}})()`;
