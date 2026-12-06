"use client";

import { useLayoutEffect } from "react";
import { restoreStatusBarMark, THEME_KEY } from "@/lib/theme";
import { reapplyTheme } from "./use-theme";

/**
 * Keeps <html data-theme> (and data-status-bar) right after the head script
 * has set them: React's development remount clears attributes it doesn't
 * manage, and another tab may change the choice (a `storage` event).
 */
export function ThemeSync() {
  useLayoutEffect(() => {
    reapplyTheme();
    restoreStatusBarMark();
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY || e.key === null) reapplyTheme();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return null;
}
