"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { exitSampleData, useSampleData } from "@/components/use-sample-data";
import { setThemePreference, useThemePreference } from "@/components/use-theme";
import type { ThemePreference } from "@/lib/theme";

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const LINK =
  "inline-flex min-h-11 items-center text-sm font-semibold text-amber-text underline underline-offset-4";

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="surface p-5 lg:p-[22px]">
      <h2 id={id} className="text-[17px] font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function SettingsView() {
  const theme = useThemePreference();
  const sample = useSampleData();

  return (
    <div className="mx-auto grid max-w-5xl gap-4 md:grid-cols-2">
      <Section id="appearance" title="Appearance">
        <p className="mt-1 text-sm text-muted">
          System matches your device&apos;s light or dark setting.
        </p>
        <SegmentedControl
          label="Theme"
          options={THEME_OPTIONS}
          value={theme}
          onChange={setThemePreference}
          className="mt-4"
        />
      </Section>

      <Section id="sample-data" title="Sample data">
        <p role="status" className="mt-1 text-sm text-muted">
          {sample === "on"
            ? "You're viewing sample data."
            : "Sample data is off."}
        </p>
        {sample !== "off" && (
          <Button
            variant="outline"
            size="lg"
            className="mt-4 w-full"
            onClick={exitSampleData}
            disabled={sample === "exiting"}
          >
            Exit sample data
          </Button>
        )}
      </Section>

      <Section id="your-data" title="Your data">
        <p className="mt-1 text-sm text-muted">
          Everything is stored only in this browser.
        </p>
        <Link href="/data" className={`${LINK} mt-2`}>
          Export or import your data
        </Link>
      </Section>

      <Section id="about" title="About">
        <p className="mt-1 text-sm text-muted">
          Why Stacked exists, and the research behind it.
        </p>
        <Link href="/about" className={`${LINK} mt-2`}>
          Why I built this
        </Link>
      </Section>
    </div>
  );
}
