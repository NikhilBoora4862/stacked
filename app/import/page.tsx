import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { ImportView } from "@/components/import/import-view";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Import a statement",
  description:
    "Read a CSV statement from your bank or card in this browser to find subscriptions you aren't tracking, price rises, trials that turned into charges, fees and Buy Now, Pay Later payments. Nothing is uploaded.",
  alternates: canonical("/import"),
};

export default function ImportPage() {
  return (
    <>
      <PageHeader title="Import a statement" />
      <PageBody>
        <BrowserOnly>
          <ImportView />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
