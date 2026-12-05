import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { SettingsView } from "@/components/settings/settings-view";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Settings",
  description:
    "Choose light or dark mode, leave the sample data, and find your data and the story behind Stacked.",
  alternates: canonical("/settings"),
};

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <PageBody>
        {/* Browser only: the saved theme and sample data are in this
            browser's storage, so the first render already shows them (no
            highlight sliding into place on load). */}
        <BrowserOnly>
          <SettingsView />
        </BrowserOnly>
      </PageBody>
    </>
  );
}
