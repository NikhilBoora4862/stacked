import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { DataView } from "@/components/data/data-view";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Your data",
  description:
    "Export or import your Stacked data as a JSON backup. Everything stays in your browser.",
  alternates: canonical("/data"),
};

export default function DataPage() {
  return (
    <>
      <PageHeader title="Your data" />
      <PageBody>
        <BrowserOnly>
          <DataView />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
