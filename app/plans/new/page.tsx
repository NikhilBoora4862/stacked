import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { NewPlan } from "@/components/plans/new-plan";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Add a plan",
  description:
    "Add a Buy Now, Pay Later plan and see its full payment schedule.",
  alternates: canonical("/plans/new"),
};

export default function NewPlanPage() {
  return (
    <>
      <PageHeader title="Add a plan" />
      <PageBody>
        <BrowserOnly>
          <NewPlan />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
