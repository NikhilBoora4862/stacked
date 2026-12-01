"use client";

import { Analytics as VercelAnalytics } from "@vercel/analytics/next";

/**
 * Anonymous page-view counts only. Query strings are dropped before sending,
 * so values like ?month= or a plan id never leave the browser. No custom
 * events: plan and payment data is never sent anywhere.
 */
export function Analytics() {
  return (
    <VercelAnalytics
      beforeSend={(event) => {
        const url = new URL(event.url);
        url.search = "";
        url.hash = "";
        return { ...event, url: url.toString() };
      }}
    />
  );
}
