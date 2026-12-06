import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { CheckView } from "@/components/check/check-view";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Can I afford it?",
  description:
    "Try a Buy Now, Pay Later purchase before you take it: see what it would leave from your next two paychecks. Nothing is saved.",
  alternates: canonical("/check"),
};

export default function CheckPage() {
  return (
    <>
      <PageHeader title="Can I afford it?" />
      <PageBody>
        <BrowserOnly>
          <CheckView />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
