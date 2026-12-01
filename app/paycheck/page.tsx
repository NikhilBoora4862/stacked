import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PaycheckView } from "@/components/paycheck/paycheck-view";

export const metadata: Metadata = { title: "Paycheck — Stacked" };

export default function PaycheckPage() {
  return (
    <BrowserOnly>
      <PaycheckView />
    </BrowserOnly>
  );
}
