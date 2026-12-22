import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { LoansView } from "@/components/loans/loans-view";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Loans",
  description:
    "Your loans, credit cards and bills in one place: the balance today, when each is paid off, and what paying a little extra would change.",
  alternates: canonical("/loans"),
};

export default function LoansPage() {
  return (
    <>
      <PageHeader title="Loans" />
      <PageBody>
        <BrowserOnly>
          <LoansView />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
