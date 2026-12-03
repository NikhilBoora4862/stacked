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
    <div className="surface flex items-center justify-between gap-3 py-2 pr-2.5 pl-5">
      <p className="text-sm">
        {/* Phones: frequency, then take-home, on two lines. */}
        <span className="block font-semibold md:inline">
          {frequencyLabel(schedule.frequency)}
        </span>
        <span className="hidden text-muted md:inline">, </span>
        <span className="font-semibold">
          {formatCents(schedule.netPayCents)}
        </span>
        <span className="text-muted"> take-home</span>
      </p>
      <Button variant="outline" className="h-11 lg:h-[38px]" onClick={onEdit}>
        Edit pay schedule
      </Button>
    </div>
  );
}
