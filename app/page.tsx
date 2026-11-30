import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { Dashboard } from "@/components/dashboard/dashboard";

export const metadata: Metadata = { title: "Dashboard — Stacked" };

export default function Home() {
  return (
    <BrowserOnly>
      <Dashboard />
    </BrowserOnly>
  );
}
