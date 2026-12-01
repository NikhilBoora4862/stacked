import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PaycheckView } from "@/components/paycheck/paycheck-view";

export const metadata: Metadata = {
  title: "Paycheck",
  description:
    "How much of each upcoming paycheck is already committed to Buy Now, Pay Later payments.",
};

export default function PaycheckPage() {
  return (
    <BrowserOnly>
      <PaycheckView />
    </BrowserOnly>
  );
}
