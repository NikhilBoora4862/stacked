/** The live site. Used for absolute URLs: link previews, robots, sitemap. */
export const SITE_URL = "https://stackedtracker.vercel.app";

/** The site's one-line description: metadata, llms.txt and JSON-LD. */
export const SITE_DESCRIPTION =
  "See every Afterpay, Klarna, Affirm, PayPal, Sezzle, and Zip payment in one place. Your data stays on your device unless you choose to sync it.";

/** The landing page's headline, also the home page's h1 before it loads. */
export const LANDING_HEADLINE = "All your Buy Now, Pay Later plans in one place.";

/** Who built Stacked: the footer, the About page and <meta name="author">. */
export const AUTHOR_NAME = "Nikhil Boora";
export const AUTHOR_URL = "https://github.com/NikhilBoora4862";

/**
 * The day Stacked was published (YYYY-MM-DD): the footer,
 * JSON-LD and llms.txt. Set by hand, and it doesn't change.
 */
export const PUBLISHED = "2026-12-04";

/**
 * The day this version was built, in New York (YYYY-MM-DD), from
 * next.config.ts: "Updated" beside Published, JSON-LD's dateModified,
 * article:modified_time and the sitemap. Outside a build (tests) it's the
 * publication date.
 */
export const UPDATED = process.env.STACKED_BUILD_DATE ?? PUBLISHED;

/** The source code, and the first release. */
export const REPO_URL = "https://github.com/NikhilBoora4862/stacked";
export const RELEASE_URL = `${REPO_URL}/releases/tag/v1.0.0`;

/** Where "Send feedback" goes: the project's GitHub issues. */
export const FEEDBACK_URL = `${REPO_URL}/issues`;
