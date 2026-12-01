import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { NewPlan } from "@/components/plans/new-plan";

export const metadata: Metadata = {
  title: "Add a plan",
  description:
    "Add a Buy Now, Pay Later plan and see its full payment schedule.",
};

export default function NewPlanPage() {
  return (
    <BrowserOnly>
      <NewPlan />
    </BrowserOnly>
  );
}
