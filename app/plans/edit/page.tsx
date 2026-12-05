import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { EditPlan } from "@/components/plans/edit-plan";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Edit plan",
  description:
    "Edit a Buy Now, Pay Later plan.",
  alternates: canonical("/plans/edit"),
};

export default function EditPlanPage() {
  return (
    <>
      <PageHeader title="Edit plan" />
      <PageBody>
        <BrowserOnly>
          <EditPlan />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
