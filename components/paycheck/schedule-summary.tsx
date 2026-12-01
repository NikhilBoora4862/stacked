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
    <div className="surface flex items-center justify-between gap-3 py-2 pr-3 pl-5">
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
      <Button variant="outline" className="h-11 px-4" onClick={onEdit}>
        Edit
      </Button>
    </div>
  );
}
