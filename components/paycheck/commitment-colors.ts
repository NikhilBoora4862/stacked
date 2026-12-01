import type { CommitmentLevel } from "@/lib/paycheck";

/*
 * One colour per commitment level, shared by the ring and the bars
 * (see DESIGN.md): sage under 50%, amber from 50%, overdue ink at 100%+.
 */
export const COMMITMENT_FILL: Record<CommitmentLevel, string> = {
  ok: "bg-primary",
  high: "bg-stacked",
  over: "bg-destructive",
};

export const COMMITMENT_STROKE: Record<CommitmentLevel, string> = {
  ok: "stroke-primary",
  high: "stroke-stacked",
  over: "stroke-destructive",
};
