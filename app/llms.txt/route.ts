import { llmsTxt } from "@/lib/site-pages";

// A plain-text summary for language models (llmstxt.org), from the same
// page list as the sitemap. It reads nothing from the request, so it's
// prerendered at build time.

export function GET() {
  return new Response(llmsTxt(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
