import { AUTHOR_NAME, AUTHOR_URL, PUBLISHED, SITE_DESCRIPTION, SITE_URL, UPDATED } from "./site";

/*
 * The public routes, in one list: the sitemap, llms.txt and each page's
 * canonical URL all come from here, so they can't drift apart.
 */

export interface PublicPage {
  path: `/${string}`;
  name: string;
  /** One line for llms.txt: what the page shows. */
  summary: string;
  changeFrequency: "monthly" | "yearly";
  priority: number;
}

export const PUBLIC_PAGES: readonly PublicPage[] = [
  {
    path: "/",
    name: "Dashboard",
    summary:
      "Total owed across every plan, what's due in the next two weeks, weeks where payments stack up, and what's left of the next paycheck. A first visit shows what Stacked does and a button to try it with sample data.",
    changeFrequency: "monthly",
    priority: 1,
  },
  {
    path: "/plans",
    name: "Plans",
    summary: "Every plan with what's left to pay, and each payment to mark paid.",
    changeFrequency: "monthly",
    priority: 0.7,
  },
  {
    path: "/calendar",
    name: "Calendar",
    summary: "A month calendar of due dates, coloured by provider.",
    changeFrequency: "monthly",
    priority: 0.6,
  },
  {
    path: "/paycheck",
    name: "Paycheck",
    summary:
      "How much of each upcoming paycheck is already committed to Buy Now, Pay Later payments.",
    changeFrequency: "monthly",
    priority: 0.7,
  },
  {
    path: "/check",
    name: "Can I afford it?",
    summary:
      "Try a purchase before you take the plan: price, provider and split, and see what it would leave from your next two paychecks, week by week. Nothing is saved.",
    changeFrequency: "monthly",
    priority: 0.6,
  },
  {
    path: "/subscriptions",
    name: "Subscriptions",
    summary:
      "Subscriptions typed in by hand: the monthly total, what renews next, free trials about to charge, and price rises.",
    changeFrequency: "monthly",
    priority: 0.6,
  },
  {
    path: "/loans",
    name: "Loans",
    summary:
      "Mortgages, car, student and personal loans, credit cards and bills, typed in by hand: the balance today, the payoff date, the interest still to pay, what paying extra each month would change, and which debt to pay first.",
    changeFrequency: "monthly",
    priority: 0.6,
  },
  {
    path: "/import",
    name: "Import a statement",
    summary:
      "Read a CSV statement from a bank or card in the browser (nothing is uploaded) to find recurring charges that aren't in Subscriptions, price rises, free trials that turned into charges, fees, duplicate charges and Buy Now, Pay Later payments.",
    changeFrequency: "monthly",
    priority: 0.6,
  },
  {
    path: "/settings",
    name: "Settings",
    summary: "Light or dark mode, leaving the sample data, and where sync stands.",
    changeFrequency: "yearly",
    priority: 0.3,
  },
  {
    path: "/account",
    name: "Account",
    summary:
      "Sign in to or create an optional account, and turn on encrypted sync between devices. Everything works without one.",
    changeFrequency: "yearly",
    priority: 0.3,
  },
  {
    path: "/account/delete",
    name: "Delete your account",
    summary: "What deleting an account removes, what stays on your devices, and the button to do it.",
    changeFrequency: "yearly",
    priority: 0.2,
  },
  {
    path: "/data",
    name: "Your data",
    summary: "Export or import everything as a JSON backup file, and delete imported statements.",
    changeFrequency: "yearly",
    priority: 0.4,
  },
  {
    path: "/about",
    name: "Why I built this",
    summary:
      "The research behind Stacked: Buy Now, Pay Later use among Gen Z, and why split payments are easy to lose track of.",
    changeFrequency: "yearly",
    priority: 0.5,
  },
  {
    path: "/privacy",
    name: "Privacy",
    summary: "What Stacked keeps, where, and who can read it, with and without an account.",
    changeFrequency: "yearly",
    priority: 0.4,
  },
];

/** The canonical URL for a route, always on the live domain. */
export function canonicalUrl(path: `/${string}`): string {
  return path === "/" ? SITE_URL : `${SITE_URL}${path}`;
}

/** `alternates` for a page's metadata export. */
export function canonical(path: `/${string}`) {
  return { canonical: canonicalUrl(path) };
}

/** /llms.txt, in the llmstxt.org shape: a title, a summary, then links. */
export function llmsTxt(): string {
  const pages = PUBLIC_PAGES.map(
    (p) => `- [${p.name}](${canonicalUrl(p.path)}): ${p.summary}`,
  ).join("\n");
  return `# Stacked

> ${SITE_DESCRIPTION}

Stacked is a free web app that puts every Buy Now, Pay Later plan (Afterpay, Klarna, Affirm, PayPal Pay in 4, Sezzle, Zip) in one place. You type in a plan and it works out every payment: the total you owe across providers, a calendar of due dates, the weeks where payments stack up, and how much of your next paycheck is already spoken for. It can also keep a list of subscriptions, work out fixed-rate loans and credit cards, remember bills, and read a CSV statement from your bank or card in the browser to find recurring charges you aren't tracking. Accounts are optional. Without one, everything you enter is stored only in your own browser (IndexedDB) and never leaves the device; a JSON backup moves it. With an account you can turn on sync: plans, payments, subscriptions, loans, bills and pay info are encrypted on the device before they're sent, with a passphrase only the user has. The server stores the email address, and how many records there are, what type each is, roughly how big, and when each changed or was deleted; it can't read what's in them. Imported statements never sync. It isn't financial advice and isn't affiliated with any provider. Built by ${AUTHOR_NAME} (${AUTHOR_URL}) as the companion to a research paper on Buy Now, Pay Later use among Gen Z. Published ${PUBLISHED}.

## Pages

${pages}
`;
}

/** The home page's JSON-LD: the app, and the site it lives on. */
export function homeJsonLd() {
  const author = { "@type": "Person", name: AUTHOR_NAME, url: AUTHOR_URL };
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_URL}/#app`,
        name: "Stacked",
        url: SITE_URL,
        description: SITE_DESCRIPTION,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Web",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        author,
        datePublished: PUBLISHED,
        dateModified: UPDATED,
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: "Stacked",
        url: SITE_URL,
        description: SITE_DESCRIPTION,
        inLanguage: "en",
        author,
      },
    ],
  };
}

/** JSON for a <script type="application/ld+json">, safe inside HTML. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
