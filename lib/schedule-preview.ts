import { formatCents, formatDueDate } from "./format";
import { generateSchedule } from "./schedule";
import type { ISODate, Plan } from "./types";

/*
 * The plan form's live preview: one chip per payment (date and amount),
 * straight from generateSchedule so it always matches what will be saved.
 */

export interface PreviewChip {
  key: string;
  dateLabel: string;
  amountCents: number;
  /** This payment carries the cents an even split leaves over. */
  carriesLeftover: boolean;
}

export interface SchedulePreviewModel {
  count: number;
  totalInterestCents: number;
  chips: PreviewChip[];
  /** Payments past the last chip ("and 6 more"). */
  hiddenCount: number;
  /** Extra cents on one payment from an even split; 0 when it divides evenly or has interest. */
  leftoverCents: number;
  /** Which payment carries them: "first" (pay in 4) or "last" (monthly at 0%). */
  leftoverOn?: "first" | "last";
}

export function schedulePreview(
  plan: Plan,
  today: ISODate,
  max = 6,
): SchedulePreviewModel {
  const { payments, totalInterestCents } = generateSchedule(plan);
  const amounts = payments.map((p) => p.amountCents);

  // Only an even split (no interest, 2+ payments) has leftover cents: the
  // one payment that differs from the rest.
  let leftoverCents = 0;
  let leftoverIndex = -1;
  if (totalInterestCents === 0 && amounts.length > 1) {
    const base = amounts[1];
    const first = amounts[0] - base;
    const last = amounts[amounts.length - 1] - amounts[0];
    if (first > 0) {
      leftoverCents = first;
      leftoverIndex = 0;
    } else if (last > 0) {
      leftoverCents = last;
      leftoverIndex = amounts.length - 1;
    }
  }

  const shown = payments.slice(0, max);
  return {
    count: payments.length,
    totalInterestCents,
    chips: shown.map((p, i) => ({
      key: p.id,
      dateLabel: formatDueDate(p.dueDate, today),
      amountCents: p.amountCents,
      carriesLeftover: i === leftoverIndex,
    })),
    hiddenCount: payments.length - shown.length,
    leftoverCents,
    leftoverOn:
      leftoverIndex === -1
        ? undefined
        : leftoverIndex === 0
          ? "first"
          : "last",
  };
}

/** "The first payment includes the extra 3¢." */
export function leftoverNote(model: SchedulePreviewModel): string | null {
  if (!model.leftoverOn || model.leftoverCents === 0) return null;
  const extra =
    model.leftoverCents < 100
      ? `${model.leftoverCents}¢`
      : formatCents(model.leftoverCents);
  return `The ${model.leftoverOn} payment includes the extra ${extra}.`;
}
