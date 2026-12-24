"use client";

import { keptWhere } from "@/lib/messages";
import { useSyncsHere } from "./sync-store";

/** "Your data stays on this device." On one that syncs: what's true there instead. */
export function KeptWhere({ what }: { what: string }) {
  return keptWhere(what, useSyncsHere());
}
