import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import Link from "next/link";
import { Analytics } from "@/components/analytics";
import { DemoBanner } from "@/components/demo-banner";
import { PAGE_CONTAINER } from "@/components/layout/container";
import { Sidebar } from "@/components/layout/sidebar";
import { LogoMark } from "@/components/logo-mark";
import { NavLink } from "@/components/nav-link";
import { cn } from "@/lib/utils";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Display face: wordmark, headings, big numbers, store names. See DESIGN.md.
const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
});

const SITE_TITLE = "Stacked — all your Buy Now, Pay Later plans in one place";
const SITE_DESCRIPTION =
  "See every Afterpay, Klarna, Affirm, PayPal, Sezzle, and Zip payment in one place. Your data stays on your device.";

// Absolute URLs for the Open Graph image. Vercel sets this on deploys.
const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = productionHost
  ? `https://${productionHost}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { template: "%s — Stacked", default: SITE_TITLE },
  description: SITE_DESCRIPTION,
  applicationName: "Stacked",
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
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Tells the browser both themes are supported before any CSS loads, so the
  // first paint and native controls already match the OS setting.
  colorScheme: "light dark",
  // Mobile browser toolbar matches the page background in each theme.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef1ea" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1412" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      {/* When a page shows a floating action button (marked data-fab), reserve
          room below the footer so it can scroll clear of the button:
          3rem button + 1rem offset + 1rem gap + the iPhone home-bar inset. */}
      <body className="flex min-h-full flex-col has-[[data-fab]]:pb-[calc(5rem+env(safe-area-inset-bottom))] lg:has-[[data-fab]]:pb-0">
        <a
          href="#main"
          className="sr-only rounded-full bg-card px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
        >
          Skip to content
        </a>
        {/* Laptop and up: persistent sidebar. Phones and tablets: the header below. */}
        <Sidebar />

        <div className="flex flex-1 flex-col lg:pl-60 xl:pl-64">
          <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur lg:hidden">
            <nav
              aria-label="Main"
              className={cn(
                PAGE_CONTAINER,
                "flex h-14 items-center justify-between",
              )}
            >
              <Link
                href="/"
                className="-ml-1 flex h-11 items-center gap-2 rounded-lg px-1 font-display text-2xl"
              >
                <LogoMark />
                Stacked
              </Link>
              <div className="-mr-2.5 flex">
                <NavLink
                  href="/plans"
                  className="flex h-11 items-center px-2.5 text-sm"
                >
                  Plans
                </NavLink>
                <NavLink
                  href="/calendar"
                  className="flex h-11 items-center px-2.5 text-sm"
                >
                  Calendar
                </NavLink>
                <NavLink
                  href="/paycheck"
                  className="flex h-11 items-center px-2.5 text-sm"
                >
                  Paycheck
                </NavLink>
              </div>
            </nav>
          </header>
          <DemoBanner />

          <main
            id="main"
            tabIndex={-1}
            className={cn(
              PAGE_CONTAINER,
              "flex-1 pt-6 pb-10 focus:outline-none lg:pt-10 lg:pb-16",
            )}
          >
            {children}
          </main>

          <footer className="border-t">
            {/* The sidebar has these links on laptop and up. */}
            <nav
              aria-label="Footer"
              className={cn(PAGE_CONTAINER, "flex gap-1 pt-3 text-sm lg:hidden")}
            >
              <NavLink
                href="/about"
                className="-ml-2 flex h-11 items-center px-2"
              >
                About
              </NavLink>
              <NavLink href="/data" className="flex h-11 items-center px-2">
                Your data
              </NavLink>
            </nav>
            <p
              className={cn(
                PAGE_CONTAINER,
                "pt-1 pb-6 text-xs leading-relaxed text-muted-foreground lg:pt-6",
              )}
            >
              Not financial advice. Stacked is not affiliated with any Buy Now,
              Pay Later provider. Your data is stored only in this browser.
              Anonymous page-view counts via Vercel Analytics; no plan data is
              ever sent.
            </p>
          </footer>
        </div>
        <Analytics />
      </body>
    </html>
  );
}
