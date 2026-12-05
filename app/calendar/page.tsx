import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { CalendarView } from "@/components/calendar/calendar-view";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Calendar",
  description:
    "A month calendar of every Buy Now, Pay Later payment, color-coded by provider.",
  alternates: canonical("/calendar"),
};

export default function CalendarPage() {
  return (
    <>
      <PageHeader title="Calendar" />
      <PageBody>
        <BrowserOnly>
          <CalendarView />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
