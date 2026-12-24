import type { Metadata } from "next";
import { DeleteView } from "@/components/account/delete-view";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Delete your account",
  description:
    "Delete your Stacked account, your email and everything you synced. What's on your devices stays unless you erase it too.",
  alternates: canonical("/account/delete"),
};

export default function DeleteAccountPage() {
  return (
    <>
      <PageHeader title="Delete your account" />
      <PageBody>
        <BrowserOnly>
          <DeleteView />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
