import type { CommitmentLevel } from "@/lib/paycheck";

/*
 * One colour per commitment level, shared by the ring and the bars
 * (see DESIGN.md): green under 50%, amber from 50%, red at 100% and over.
 * Graphics only: the percentage is always printed as text beside them.
 */
export const COMMITMENT_FILL: Record<CommitmentLevel, string> = {
  ok: "bg-green",
  high: "bg-amber",
  over: "bg-red",
};

export const COMMITMENT_STROKE: Record<CommitmentLevel, string> = {
  ok: "stroke-green",
  high: "stroke-amber",
  over: "stroke-red",
};
