import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageSkeleton } from "@/components/layout/page-header";
import { DebtDetail } from "@/components/loans/debt-detail";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Loan",
  description: "Payment schedule, payoff date and extra payments for one loan or card.",
  alternates: canonical("/loans/view"),
};

export default function ViewLoanPage() {
  return (
    <BrowserOnly fallback={<PageSkeleton title="Loan" />}>
      <DebtDetail />
    </BrowserOnly>
  );
}
