import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { DemoBanner } from "@/components/demo-banner";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Stacked — all your Buy Now, Pay Later plans in one place",
  description:
    "See every Afterpay, Klarna, Affirm, PayPal, Sezzle, and Zip payment in one place. Your data stays on your device.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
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
        <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
          <nav className="mx-auto flex h-14 w-full max-w-md items-center justify-between px-4">
            <Link href="/" className="text-lg font-semibold tracking-tight">
              Stacked
            </Link>
            <div className="-mr-2.5 flex">
              <Link
                href="/plans"
                className="flex h-11 items-center px-2.5 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                Plans
              </Link>
              <Link
                href="/calendar"
                className="flex h-11 items-center px-2.5 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                Calendar
              </Link>
              <Link
                href="/paycheck"
                className="flex h-11 items-center px-2.5 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                Paycheck
              </Link>
            </div>
          </nav>
        </header>
        <DemoBanner />

        <main className="mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-8">
          {children}
        </main>

        <footer className="border-t">
          <nav
            aria-label="Footer"
            className="mx-auto flex max-w-md gap-1 px-4 pt-3 text-sm"
          >
            <Link
              href="/about"
              className="-ml-2 flex h-11 items-center px-2 font-medium text-muted-foreground hover:text-foreground"
            >
              About
            </Link>
            <Link
              href="/data"
              className="flex h-11 items-center px-2 font-medium text-muted-foreground hover:text-foreground"
            >
              Your data
            </Link>
          </nav>
          <p className="mx-auto max-w-md px-4 pt-1 pb-6 text-xs leading-relaxed text-muted-foreground">
            Not financial advice. Stacked is not affiliated with any Buy Now,
            Pay Later provider. Your data is stored only in this browser.
          </p>
        </footer>
      </body>
    </html>
  );
}
