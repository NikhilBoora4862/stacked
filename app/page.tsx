import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { Dashboard } from "@/components/dashboard/dashboard";

export const metadata: Metadata = {
  description:
    "See every Buy Now, Pay Later plan in one place: your total owed, what's due soon, and the weeks where payments stack up.",
};

export default function Home() {
  return (
    <BrowserOnly>
      <Dashboard />
    </BrowserOnly>
  );
}
