import type { CommitmentLevel } from "@/lib/paycheck";

/*
 * One colour per commitment level, for the paycheck bars
 * (see DESIGN.md): green under 50%, amber from 50%, red at 100% and over.
 * Graphics only: the percentage is always printed as text beside them.
 */
export const COMMITMENT_FILL: Record<CommitmentLevel, string> = {
  ok: "bg-green",
  high: "bg-amber",
  over: "bg-red",
};
