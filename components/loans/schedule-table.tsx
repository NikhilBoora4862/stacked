"use client";

import { useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { scheduleByYear, type DebtPlan, type ScheduleYear } from "@/lib/debts";
import { formatCents, formatDueDate } from "@/lib/format";
import type { ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EstimateNote } from "./estimate-note";

/** Every payment, a closed section per year. */
export function ScheduleTable({ schedule, today }: { schedule: DebtPlan; today: ISODate }) {
  const years = scheduleByYear(schedule.rows);
  const escrow = schedule.rows.some((r) => r.escrowCents > 0);
  return (
    <section aria-labelledby="schedule-title" className="surface p-5 lg:p-[22px]">
      <h2 id="schedule-title" className="text-[17px] font-bold">
        Schedule
      </h2>
      <p className="mt-0.5 text-[13px] text-muted">
        {schedule.payoffDate
          ? `${schedule.rows.length} payments, by year.`
          : `${schedule.note}. The first ${schedule.rows.length} payments, by year.`}
      </p>
      <div className="mt-3">
        {years.map((y) => (
          <Year key={y.year} year={y} today={today} />
        ))}
      </div>
      {escrow && (
        <p className="mt-3 text-[13px] text-muted">
          Payments include escrow and PMI, so principal and interest add up to
          less.
        </p>
      )}
      <EstimateNote className={escrow ? "mt-1" : "mt-3"} />
    </section>
  );
}

function Year({ year: y, today }: { year: ScheduleYear; today: ISODate }) {
  const [open, setOpen] = useState(false);
  // The rows are made when the year is first opened, not 360 at once.
  const [opened, setOpened] = useState(false);
  return (
    <Disclosure
      className="border-t border-line first:border-t-0"
      buttonClassName="py-2.5"
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setOpened(true);
      }}
      label={() => (
        <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:justify-between sm:gap-x-3">
          <span className="text-[15px]">{y.year}</span>
          <span className="text-[13px] font-medium text-muted tabular-nums">
            {formatCents(y.interestCents)} interest, {formatCents(y.balanceCents)} left
          </span>
        </span>
      )}
    >
      {opened && (
        <table className="mb-3 w-full text-right text-[11px] tabular-nums sm:text-[13px]">
          <caption className="sr-only">Payments in {y.year}</caption>
          <thead className="text-muted">
            <tr>
              <th scope="col" className="py-1.5 text-left font-medium">Date</th>
              <th scope="col" className="py-1.5 pl-1.5 font-medium">Payment</th>
              <th scope="col" className="py-1.5 pl-1.5 font-medium">Principal</th>
              <th scope="col" className="py-1.5 pl-1.5 font-medium">Interest</th>
              <th scope="col" className="py-1.5 pl-1.5 font-medium">Balance</th>
            </tr>
          </thead>
          <tbody>
            {y.rows.map((r) => (
              <tr key={r.number} className={cn("border-t border-line", r.date < today && "text-muted")}>
                <th scope="row" className="py-2 text-left font-medium whitespace-nowrap">
                  {/* The year is the section's heading. */}
                  {formatDueDate(r.date, r.date)}
                </th>
                <td className="py-2 pl-1.5 font-semibold">{formatCents(r.paymentCents)}</td>
                <td className="py-2 pl-1.5">{formatCents(r.principalCents)}</td>
                <td className="py-2 pl-1.5">{formatCents(r.interestCents)}</td>
                <td className="py-2 pl-1.5">{formatCents(r.balanceCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Disclosure>
  );
}
