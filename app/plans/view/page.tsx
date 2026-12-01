import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PlanDetail } from "@/components/plans/plan-detail";

export const metadata: Metadata = {
  title: "Plan",
  description:
    "Payment schedule and status for one Buy Now, Pay Later plan.",
};

export default function ViewPlanPage() {
  return (
    <BrowserOnly>
      <PlanDetail />
    </BrowserOnly>
  );
}
