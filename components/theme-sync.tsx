"use client";

import { useLayoutEffect } from "react";
import { THEME_KEY } from "@/lib/theme";
import { reapplyTheme } from "./use-theme";

/**
 * Keeps <html data-theme> right after the head script has set it: React's
 * development remount clears attributes it doesn't manage, and another tab
 * may change the choice (a `storage` event).
 */
export function ThemeSync() {
  useLayoutEffect(() => {
    reapplyTheme();
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY || e.key === null) reapplyTheme();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return null;
}
