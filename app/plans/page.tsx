import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PlanList } from "@/components/plans/plan-list";

export const metadata: Metadata = {
  title: "Your plans",
  description:
    "All your Buy Now, Pay Later plans and their remaining balances.",
};

export default function PlansPage() {
  return (
    <BrowserOnly>
      <PlanList />
    </BrowserOnly>
  );
}
