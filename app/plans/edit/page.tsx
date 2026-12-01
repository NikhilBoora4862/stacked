import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { EditPlan } from "@/components/plans/edit-plan";

export const metadata: Metadata = {
  title: "Edit plan",
  description:
    "Edit a Buy Now, Pay Later plan.",
};

export default function EditPlanPage() {
  return (
    <BrowserOnly>
      <EditPlan />
    </BrowserOnly>
  );
}
