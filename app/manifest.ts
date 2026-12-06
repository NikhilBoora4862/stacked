import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION } from "@/lib/site";
import { THEME_PAGE_COLOR } from "@/lib/theme";

/*
 * The web app manifest (/manifest.webmanifest), so Stacked can be installed
 * and opens like an app. Colours are motion-2's dark page token; the icons
 * are the app icon, built by `node scripts/make-favicon.mjs`.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Stacked",
    short_name: "Stacked",
    description: SITE_DESCRIPTION,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: THEME_PAGE_COLOR.dark,
    theme_color: THEME_PAGE_COLOR.dark,
    categories: ["finance"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
