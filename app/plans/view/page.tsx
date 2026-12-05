import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageSkeleton } from "@/components/layout/page-header";
import { PlanDetail } from "@/components/plans/plan-detail";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Plan",
  description:
    "Payment schedule and status for one Buy Now, Pay Later plan.",
  alternates: canonical("/plans/view"),
};

export default function ViewPlanPage() {
  return (
    <BrowserOnly fallback={<PageSkeleton title="Plan" />}>
      <PlanDetail />
    </BrowserOnly>
  );
}
