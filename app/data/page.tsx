import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { DataView } from "@/components/data/data-view";

export const metadata: Metadata = { title: "Your data — Stacked" };

export default function DataPage() {
  return (
    <BrowserOnly>
      <DataView />
    </BrowserOnly>
  );
}
