"use client";

import { CalendarPlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { todayISO } from "@/lib/format";
import { CALENDAR_EXPORT_FAILED, CALENDAR_EXPORT_NOTE } from "@/lib/messages";
import { readAllData } from "@/lib/repo";
import { cn } from "@/lib/utils";

/** The calendar file's builder loads on the first tap, not with the page. */
const calendarTools = () =>
  Promise.all([import("@/lib/ics"), import("@/lib/plan-payments")]);

/**
 * "Add to calendar": builds an .ics file of every unpaid payment and the
 * coming year's subscription renewals from what's stored in this browser,
 * and downloads it. Nothing is sent anywhere. On /calendar and Your data.
 */
export function AddToCalendar({
  className,
  buttonClassName,
}: {
  className?: string;
  buttonClassName?: string;
}) {
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function handleClick() {
    setMessage(null);
    try {
      const [[ics, { paymentsForPlan }], data] = await Promise.all([
        calendarTools(),
        readAllData(),
      ]);
      const today = todayISO();
      const items = data.plans.map((plan) => ({
        plan,
        payments: paymentsForPlan(plan, data.paymentStatuses, data.extraPayments ?? []),
      }));
      const events = ics.calendarEvents({
        items,
        subscriptions: data.subscriptions ?? [],
        today,
      });
      if (events.length === 0) {
        setMessage({ tone: "ok", text: ics.NOTHING_TO_EXPORT });
        return;
      }
      const url = URL.createObjectURL(
        new Blob([ics.serializeCalendar(events, new Date())], {
          type: "text/calendar;charset=utf-8",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = ics.icsFileName(today);
      a.click();
      URL.revokeObjectURL(url);
      setMessage({ tone: "ok", text: ics.exportedMessage(events.length) });
    } catch {
      setMessage({ tone: "error", text: CALENDAR_EXPORT_FAILED });
    }
  }

  return (
    <div className={className}>
      <Button
        variant="outline"
        size="lg"
        className={cn("gap-[7px]", buttonClassName)}
        onClick={handleClick}
      >
        <CalendarPlusIcon aria-hidden strokeWidth={1.8} /> Add to calendar
      </Button>
      <p className="mt-2 text-[13px] text-muted">{CALENDAR_EXPORT_NOTE}</p>
      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={cn(
            "mt-1 text-[13px]",
            message.tone === "error" ? "font-medium text-red" : "text-ink",
          )}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
