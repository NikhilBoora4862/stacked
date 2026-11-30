import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { NewPlan } from "@/components/plans/new-plan";

export const metadata: Metadata = { title: "Add a plan — Stacked" };

export default function NewPlanPage() {
  return (
    <BrowserOnly>
      <NewPlan />
    </BrowserOnly>
  );
}
