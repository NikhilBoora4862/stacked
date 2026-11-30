import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { CalendarView } from "@/components/calendar/calendar-view";

export const metadata: Metadata = { title: "Calendar — Stacked" };

export default function CalendarPage() {
  return (
    <BrowserOnly>
      <CalendarView />
    </BrowserOnly>
  );
}
