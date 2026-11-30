import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PlanList } from "@/components/plans/plan-list";

export const metadata: Metadata = { title: "Your plans — Stacked" };

export default function PlansPage() {
  return (
    <BrowserOnly>
      <PlanList />
    </BrowserOnly>
  );
}
