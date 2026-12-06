"use client";

import { useEffect } from "react";
import { showActionToast } from "@/components/toast";
import {
  serviceWorkerUrl,
  shouldRegister,
  UPDATE_TOAST,
  urlsToWarm,
} from "@/lib/service-worker";

/** Set per build in next.config.ts (the commit on Vercel). */
const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";

/**
 * Registers public/sw.js (production builds only) after the page has
 * loaded, so the app opens offline. When a new version's worker is waiting,
 * a toast says "Update available" with Reload; only that tap tells the
 * worker to take over (SKIP_WAITING), and the page reloads once it has.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (
      !shouldRegister({
        production: process.env.NODE_ENV === "production",
        supported: "serviceWorker" in navigator,
      })
    ) {
      return;
    }
    const sw = navigator.serviceWorker;

    const offer = (worker: ServiceWorker) =>
      showActionToast(UPDATE_TOAST.title, UPDATE_TOAST.action, () => {
        sw.addEventListener("controllerchange", () => window.location.reload(), {
          once: true,
        });
        worker.postMessage({ type: "SKIP_WAITING" });
      });

    const register = async () => {
      // A first visit: nothing was controlled while it loaded.
      const firstVisit = !sw.controller;
      const registration = await sw.register(serviceWorkerUrl(BUILD), {
        scope: "/",
        updateViaCache: "none",
      });
      if (registration.waiting && sw.controller) offer(registration.waiting);
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          // Installed while another worker runs the page: an update.
          if (worker.state === "installed" && sw.controller) offer(worker);
        });
      });
      if (firstVisit) {
        const ready = await sw.ready;
        ready.active?.postMessage({
          type: "CACHE_URLS",
          urls: urlsToWarm(
            performance.getEntriesByType("resource").map((e) => e.name),
            window.location.origin,
            window.location.href,
          ),
        });
      }
    };

    const start = () => void register().catch(() => {});
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, []);
  return null;
}
