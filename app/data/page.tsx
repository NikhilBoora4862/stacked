import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { DataView } from "@/components/data/data-view";

export const metadata: Metadata = {
  title: "Your data",
  description:
    "Export or import your Stacked data as a JSON backup. Everything stays in your browser.",
};

export default function DataPage() {
  return (
    <BrowserOnly>
      <DataView />
    </BrowserOnly>
  );
}
