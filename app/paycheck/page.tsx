import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { PaycheckView } from "@/components/paycheck/paycheck-view";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Paycheck",
  description:
    "How much of each upcoming paycheck is already committed to Buy Now, Pay Later payments.",
  alternates: canonical("/paycheck"),
};

export default function PaycheckPage() {
  return (
    <>
      <PageHeader title="Paycheck" />
      <PageBody>
        <BrowserOnly>
          <PaycheckView />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
