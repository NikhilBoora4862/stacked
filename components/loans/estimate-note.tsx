import { ESTIMATE_NOTE } from "@/lib/debts";
import { cn } from "@/lib/utils";

/** Under every result worked out from a loan or card. */
export function EstimateNote({ className }: { className?: string }) {
  return <p className={cn("text-[13px] text-muted", className)}>{ESTIMATE_NOTE}</p>;
}
