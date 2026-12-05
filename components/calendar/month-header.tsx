import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function MonthHeader({
  label,
  onPrev,
  onNext,
  onToday,
  todayDisabled,
}: {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  todayDisabled: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Previous month"
          onClick={onPrev}
        >
          <ChevronLeftIcon className="icon-optical-left size-5" strokeWidth={1.8} />
        </Button>
        <h2
          aria-live="polite"
          className="min-w-40 text-center text-[17px] font-bold lg:min-w-52"
        >
          {label}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Next month"
          onClick={onNext}
        >
          <ChevronRightIcon className="icon-optical-right size-5" strokeWidth={1.8} />
        </Button>
      </div>
      <Button
        variant="outline"
        className="h-11 lg:h-[38px]"
        onClick={onToday}
        disabled={todayDisabled}
      >
        Today
      </Button>
    </div>
  );
}
