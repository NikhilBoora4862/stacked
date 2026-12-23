import type { Metadata } from "next";
import { AccountView } from "@/components/account/account-view";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Account",
  description:
    "Sign in or create an optional Stacked account. Everything in Stacked works without one.",
  alternates: canonical("/account"),
};

export default function AccountPage() {
  return (
    <>
      <PageHeader title="Account" />
      <PageBody>
        <BrowserOnly>
          <AccountView />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
