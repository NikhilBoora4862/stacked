"use client";

import { useSyncExternalStore } from "react";
import { motionDuration } from "@/lib/motion";
import {
  applyTheme,
  isIosHomeScreenApp,
  readThemePreference,
  resolveTheme,
  saveThemePreference,
  systemPrefersDark,
  THEME_KEY,
  type ThemePreference,
} from "@/lib/theme";

/*
 * The theme choice in React. The inline head script (THEME_SCRIPT) applies
 * it before first paint; this keeps components in step when it changes here
 * or in another tab.
 */

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY || e.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The saved choice: "system" on the server and during hydration. */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(
    subscribe,
    () => readThemePreference(),
    () => "system",
  );
}

const noSubscribe = () => () => {};

/** Opened from the home screen on iOS. False on the server and hydrating. */
export function useIosHomeScreenApp(): boolean {
  return useSyncExternalStore(noSubscribe, () => isIosHomeScreenApp(), () => false);
}

let fadeTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Saves and applies a new choice. Colours cross-fade over --motion-base
 * (the theme-fade class in globals.css); instantly with reduced motion.
 */
export function setThemePreference(preference: ThemePreference) {
  saveThemePreference(preference);
  const root = document.documentElement;
  const ms = motionDuration("base");
  clearTimeout(fadeTimer);
  if (ms > 0) {
    root.classList.add("theme-fade");
    fadeTimer = setTimeout(() => root.classList.remove("theme-fade"), ms + 50);
  }
  applyTheme(resolveTheme(preference, systemPrefersDark()));
  for (const listener of listeners) listener();
}

/** Re-applies the saved choice (after another tab changes it). */
export function reapplyTheme() {
  applyTheme(resolveTheme(readThemePreference(), systemPrefersDark()));
}
