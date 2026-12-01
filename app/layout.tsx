import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Analytics } from "@/components/analytics";
import { DemoBanner } from "@/components/demo-banner";
import { LogoMark } from "@/components/logo-mark";
import { NavLink } from "@/components/nav-link";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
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
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* When a page shows a floating action button (marked data-fab), reserve
          room below the footer so it can scroll clear of the button:
          3rem button + 1rem offset + 1rem gap + the iPhone home-bar inset. */}
      <body className="flex min-h-full flex-col has-[[data-fab]]:pb-[calc(5rem+env(safe-area-inset-bottom))]">
        <a
          href="#main"
          className="sr-only rounded-md bg-background px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
        >
          Skip to content
        </a>
        <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
          <nav
            aria-label="Main"
            className="mx-auto flex h-14 w-full max-w-md items-center justify-between px-4"
          >
            <Link
              href="/"
              className="flex items-center gap-2 text-lg font-semibold tracking-tight"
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
          className="mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-8 focus:outline-none"
        >
          {children}
        </main>

        <footer className="border-t">
          <nav
            aria-label="Footer"
            className="mx-auto flex max-w-md gap-1 px-4 pt-3 text-sm"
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
          <p className="mx-auto max-w-md px-4 pt-1 pb-6 text-xs leading-relaxed text-muted-foreground">
            Not financial advice. Stacked is not affiliated with any Buy Now,
            Pay Later provider. Your data is stored only in this browser.
            Anonymous page-view counts via Vercel Analytics; no plan data is
            ever sent.
          </p>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
