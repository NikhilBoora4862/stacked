import { Button } from "@/components/ui/button";
import { formatCents } from "@/lib/format";
import { frequencyLabel } from "@/lib/pay-schedule-form";
import type { PaySchedule } from "@/lib/types";

export function ScheduleSummary({
  schedule,
  onEdit,
}: {
  schedule: PaySchedule;
  onEdit: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-2">
      <p className="text-sm">
        <span className="font-medium">
          {frequencyLabel(schedule.frequency)}
        </span>
        <span className="text-muted-foreground"> · </span>
        <span className="tabular-nums">
          {formatCents(schedule.netPayCents)}
        </span>
        <span className="text-muted-foreground"> take-home</span>
      </p>
      <Button variant="ghost" className="-mr-2 h-11 px-3" onClick={onEdit}>
        Edit
      </Button>
    </div>
  );
}
