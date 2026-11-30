"use client";

import { use, type ReactNode } from "react";
import { browser } from "react-dom";

export function BrowserGate({ children }: { children: ReactNode }) {
  use(browser("Plans are stored in this browser's IndexedDB."));
  return children;
}
