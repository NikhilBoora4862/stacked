import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { SubscriptionsView } from "@/components/subscriptions/subscriptions-view";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Subscriptions",
  description:
    "Your subscriptions in one place: what they cost each month, what renews next, and which free trials are about to start charging.",
  alternates: canonical("/subscriptions"),
};

export default function SubscriptionsPage() {
  return (
    <>
      <PageHeader title="Subscriptions" />
      <PageBody>
        <BrowserOnly>
          <SubscriptionsView />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
