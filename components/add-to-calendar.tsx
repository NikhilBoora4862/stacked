"use client";

import { CalendarPlusIcon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { downloadFile } from "@/lib/download";
import { todayISO } from "@/lib/format";
import { CALENDAR_EXPORT_FAILED, CALENDAR_EXPORT_NOTE } from "@/lib/messages";
import { readAllData } from "@/lib/repo";
import { cn } from "@/lib/utils";

/** The calendar file's builder loads on the first tap, not with the page. */
const calendarTools = () =>
  Promise.all([import("@/lib/ics"), import("@/lib/plan-payments")]);

/**
 * "Add to calendar": builds an .ics file of every unpaid payment and the
 * coming year's subscription renewals, loan payments and bills from what's stored in this browser,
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
  const [reminder, setReminder] = useState(false);
  const reminderId = useId();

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
        debts: data.debts ?? [],
        bills: data.bills ?? [],
        today,
      });
      if (reminder) events.push(ics.importReminderEvent(today));
      if (events.length === 0) {
        setMessage({ tone: "ok", text: ics.NOTHING_TO_EXPORT });
        return;
      }
      downloadFile(
        ics.icsFileName(today),
        ics.serializeCalendar(events, new Date()),
        "text/calendar;charset=utf-8",
      );
      setMessage({ tone: "ok", text: ics.exportedMessage(events.length) });
    } catch {
      setMessage({ tone: "error", text: CALENDAR_EXPORT_FAILED });
    }
  }

  return (
    <div className={className}>
      {/* Off by default: a monthly "Import your statement" event in the file. */}
      <div className="mb-2 flex min-h-11 items-center gap-3">
        <Switch
          id={reminderId}
          // A 46px-tall hit area on phones (the switch is 18px).
          className="after:-inset-y-3.5"
          checked={reminder}
          onCheckedChange={setReminder}
        />
        <Label htmlFor={reminderId} className="text-sm font-medium">
          Monthly reminder to import your statement
        </Label>
      </div>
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
