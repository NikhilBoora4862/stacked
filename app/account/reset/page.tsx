import type { Metadata } from "next";
import { ResetView } from "@/components/account/reset-view";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Reset your password",
  description: "Choose a new password for your Stacked account.",
  alternates: canonical("/account/reset"),
  // Only useful from the link in a reset email.
  robots: { index: false },
};

export default function ResetPage() {
  return (
    <>
      <PageHeader title="Reset your password" />
      <PageBody>
        <BrowserOnly>
          <ResetView />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
