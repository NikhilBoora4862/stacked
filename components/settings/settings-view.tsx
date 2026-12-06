"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Collapse } from "@/components/collapse";
import { pageTransitionRunning } from "@/components/page-transitions";
import { arrivedByNavigation } from "@/components/route-memory";
import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { exitSampleData, useSampleData } from "@/components/use-sample-data";
import {
  setThemePreference,
  useIosHomeScreenApp,
  useThemePreference,
} from "@/components/use-theme";
import { STATUS_BAR_NOTE, type ThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const LINK =
  "link-draw-host inline-flex min-h-11 items-center text-sm font-semibold text-amber-text";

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

/**
 * Opened from another page (the sidebar, the phone gear), the content fades
 * up 8px (--motion-base); on a load or refresh it's simply there. Exiting
 * sample data collapses the button and says "Sample data is off." (the
 * page then reloads, saying the same).
 */
export function SettingsView() {
  const theme = useThemePreference();
  const homeScreenApp = useIosHomeScreenApp();
  const sample = useSampleData();
  // Fades up when opened from another page, unless the page transition
  // is already sliding it in (browsers without View Transitions).
  const [arrived] = useState(
    () => arrivedByNavigation("/settings") && !pageTransitionRunning(),
  );

  return (
    <div
      className={cn(
        "mx-auto grid max-w-5xl gap-4 md:grid-cols-2",
        arrived && "enter-up",
      )}
    >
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
        {/* iOS reads the status bar style only when the app opens. */}
        {homeScreenApp && (
          <p className="mt-3 text-sm text-muted">{STATUS_BAR_NOTE}</p>
        )}
      </Section>

      <Section id="sample-data" title="Sample data">
        <p role="status" className="mt-1 text-sm text-muted">
          {sample === "on"
            ? "You're viewing sample data."
            : "Sample data is off."}
        </p>
        {sample !== "off" && (
          <Collapse open={sample === "on"} speed="medium">
            <div className="pt-4">
              <Button
                variant="outline"
                size="lg"
                className="w-full"
                onClick={exitSampleData}
                disabled={sample === "exiting"}
              >
                Exit sample data
              </Button>
            </div>
          </Collapse>
        )}
      </Section>

      <Section id="your-data" title="Your data">
        <p className="mt-1 text-sm text-muted">
          Everything is stored only in this browser.
        </p>
        <Link href="/data" className={`${LINK} mt-2`}>
          <span className="link-draw link-draw-rest">
            Export or import your data
          </span>
        </Link>
      </Section>

      <Section id="about" title="About">
        <p className="mt-1 text-sm text-muted">
          Why Stacked exists, and the research behind it.
        </p>
        <Link href="/about" className={`${LINK} mt-2`}>
          <span className="link-draw link-draw-rest">Why I built this</span>
        </Link>
      </Section>
    </div>
  );
}
