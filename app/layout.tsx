import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import Link from "next/link";
import { Analytics } from "@/components/analytics";
import { BrowserOnly } from "@/components/browser-only";
import { DemoModeSync } from "@/components/demo-mode-sync";
import { AddPlanButton } from "@/components/layout/add-plan-button";
import { BottomNav } from "@/components/layout/bottom-nav";
import { PAGE_CONTAINER } from "@/components/layout/container";
import { PhoneTopRow } from "@/components/layout/phone-top-row";
import { SampleDataNote } from "@/components/layout/sample-data-note";
import { Sidebar } from "@/components/layout/sidebar";
import { SiteDates } from "@/components/layout/site-dates";
import { Toaster } from "@/components/toast";
import { CommandPalette } from "@/components/command-palette";
import { PageTransitions } from "@/components/page-transitions";
import { RouteMemory } from "@/components/route-memory";
import { ServiceWorker } from "@/components/service-worker";
import { SyncAgent } from "@/components/sync/sync-agent";
import { ThemeSync } from "@/components/theme-sync";
import {
  AUTHOR_NAME,
  AUTHOR_URL,
  SITE_DESCRIPTION,
  SITE_URL,
} from "@/lib/site";
import { SAMPLE_FLAG_SCRIPT } from "@/lib/sample-flag";
import { THEME_PAGE_COLOR, THEME_SCRIPT } from "@/lib/theme";
import { cn } from "@/lib/utils";
import "./globals.css";

// The one typeface (variable, 400–800). See DESIGN.md.
const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

const SITE_TITLE = "Stacked — all your Buy Now, Pay Later plans in one place";

// Absolute URLs for the Open Graph image: the live site on any Vercel
// deploy (production or preview), localhost otherwise. Pinned rather than
// read from VERCEL_PROJECT_PRODUCTION_URL, which may name another of the
// project's domains.
const siteUrl = process.env.VERCEL ? SITE_URL : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { template: "%s — Stacked", default: SITE_TITLE },
  description: SITE_DESCRIPTION,
  applicationName: "Stacked",
  authors: [{ name: AUTHOR_NAME, url: AUTHOR_URL }],
  openGraph: {
    type: "website",
    siteName: "Stacked",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  // Added to an iPhone's home screen: opens full screen, named Stacked.
  // Status bar "black", fixed in the HTML (iOS ignores a tag a script
  // sets): a solid black bar with white text and the page starting below
  // it, in either theme.
  appleWebApp: { capable: true, title: "Stacked", statusBarStyle: "black" },
  // Next writes the standard mobile-web-app-capable; older iOS reads this.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Draw under the notch and home indicator, so env(safe-area-inset-*) is
  // real: the header, bottom nav, sheets and toasts pad themselves by it.
  viewportFit: "cover",
  // Tells the browser both themes are supported before any CSS loads. The
  // head script then sets the one in use (Settings, or the OS setting).
  colorScheme: "light dark",
  // Mobile browser toolbar matches the page background in each theme. The
  // head script rewrites both to the chosen theme's colour.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_PAGE_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_PAGE_COLOR.dark },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the head script sets data-theme and
    // color-scheme on <html> before React hydrates.
    <html
      lang="en"
      className={`${manrope.variable} h-full`}
      suppressHydrationWarning
    >
      <head>
        {/* Light or dark before first paint, so a saved choice never
            flashes the other theme (lib/theme.ts). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* Sample data on? Marks <html data-sample> so the top bar holds
            the pill's place before it loads (lib/sample-flag.ts). */}
        <script dangerouslySetInnerHTML={{ __html: SAMPLE_FLAG_SCRIPT }} />
      </head>
      {/* Phones and tablets: room at the bottom so the last content scrolls
          clear of the floating nav (24px + 72px) and the + button above it. */}
      <body className="relative flex min-h-full flex-col pb-[calc(184px+env(safe-area-inset-bottom))] lg:pb-0">
        <a
          href="#main"
          className="sr-only rounded-lg bg-surface px-4 text-sm font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:flex focus:h-11 focus:items-center"
        >
          Skip to content
        </a>
        {/* Laptop and up: persistent sidebar. Phones and tablets: the top
            row, the bottom nav and the + button. */}
        <Sidebar />

        <div className="flex flex-1 flex-col lg:pl-[232px]">
          <PhoneTopRow />

          {/* At least a screen tall, so the footer starts below the fold and
              a page swapping its skeleton for shorter content can't pull it
              up into view (layout shift). */}
          <main id="main" tabIndex={-1} className="min-h-dvh flex-1 focus:outline-none">
            {/* Inside main and the browser-only boundary, so the note
                appears in the same render as the page's content instead of
                pushing it down afterwards (layout shift). */}
            <BrowserOnly fallback={null}>
              <div className={cn(PAGE_CONTAINER, "lg:hidden")}>
                <SampleDataNote className="mt-3" />
              </div>
            </BrowserOnly>
            {children}
          </main>

          <footer className="border-t border-line">
            {/* The sidebar has these links on laptop and up. */}
            <nav
              aria-label="Footer"
              className={cn(PAGE_CONTAINER, "flex gap-1 pt-3 text-sm lg:hidden")}
            >
              <Link
                href="/about"
                className="link-draw-host -ml-2 flex h-11 items-center rounded-md px-2 font-medium text-nav transition-colors duration-(--motion-fast) ease-motion hover:text-ink"
              >
                <span className="link-draw">About</span>
              </Link>
              <Link
                href="/data"
                className="link-draw-host flex h-11 items-center rounded-md px-2 font-medium text-nav transition-colors duration-(--motion-fast) ease-motion hover:text-ink"
              >
                <span className="link-draw">Your data</span>
              </Link>
              <Link
                href="/privacy"
                className="link-draw-host flex h-11 items-center rounded-md px-2 font-medium text-nav transition-colors duration-(--motion-fast) ease-motion hover:text-ink"
              >
                <span className="link-draw">Privacy</span>
              </Link>
            </nav>
            <p
              className={cn(
                PAGE_CONTAINER,
                "pt-1 text-xs leading-relaxed text-muted lg:pt-5",
              )}
            >
              Built by{" "}
              {/* A 44px+ tap area without changing the line: an invisible
                  ::after, grown down on phones (About and Your data sit
                  just above) and evenly on laptops. */}
              <a
                href={AUTHOR_URL}
                className="link-draw link-draw-rest relative font-semibold text-ink after:absolute after:inset-x-0 after:-top-1 after:-bottom-6 hover:text-amber-text lg:after:-inset-y-3.5"
              >
                {AUTHOR_NAME}
              </a>
              . <SiteDates />
            </p>
            {/* The container sets the width; the paragraph keeps its 65ch measure. */}
            <div className={cn(PAGE_CONTAINER, "pt-1 pb-6")}>
              <p className="max-w-[65ch] text-xs leading-relaxed text-muted">
                Not financial advice. Stacked is not affiliated with any Buy
                Now, Pay Later provider. Your data stays in this browser unless
                you turn on sync, which encrypts it first. Anonymous page-view
                counts via Vercel Analytics, never with plan data.{" "}
                <Link
                  href="/privacy"
                  className="link-draw link-draw-rest relative hidden font-semibold text-ink after:absolute after:-inset-x-1 after:-inset-y-3.5 hover:text-amber-text lg:inline"
                >
                  Privacy
                </Link>
              </p>
            </div>
          </footer>
        </div>

        <BottomNav />
        <AddPlanButton />
        <Toaster />
        <CommandPalette />
        <Analytics />
        <DemoModeSync />
        <ThemeSync />
        <RouteMemory />
        <PageTransitions />
        <ServiceWorker />
        <SyncAgent />
      </body>
    </html>
  );
}
