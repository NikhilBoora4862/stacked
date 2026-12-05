import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { PlanList } from "@/components/plans/plan-list";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Your plans",
  description:
    "All your Buy Now, Pay Later plans and their remaining balances.",
  alternates: canonical("/plans"),
};

export default function PlansPage() {
  return (
    <>
      <PageHeader title="Plans" />
      <PageBody>
        <BrowserOnly>
          <PlanList />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
