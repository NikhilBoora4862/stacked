import type { Metadata } from "next";
import { BrowserOnly } from "@/components/browser-only";
import { PageSkeleton } from "@/components/layout/page-header";
import { Dashboard } from "@/components/dashboard/dashboard";
import { LANDING_HEADLINE } from "@/lib/site";
import { canonical, homeJsonLd, jsonLdScript } from "@/lib/site-pages";

export const metadata: Metadata = {
  description:
    "See every Buy Now, Pay Later plan in one place: your total owed, what's due soon, and the weeks where payments stack up.",
  alternates: canonical("/"),
};

export default function Home() {
  return (
    <>
      {/* og:type "website" comes from the root layout's metadata. Next's
          metadata API only writes article:published_time for og:type
          "article", so this tag goes here; React moves it into <head>. */}
      <meta
        property="article:published_time"
        content="2026-12-04T08:00:00-05:00"
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(homeJsonLd()) }}
      />
      {/* What a visitor sees depends on what's stored in their browser (the
          landing page, or their dashboard), so the server sends the
          landing headline as the h1 until it knows. */}
      <BrowserOnly fallback={<PageSkeleton title={LANDING_HEADLINE} />}>
        <Dashboard />
      </BrowserOnly>
    </>
  );
}
