/*
 * When a plan link may morph into the plan page with the View Transitions
 * API (components/plan-link.tsx). Anything else is an ordinary navigation:
 * a browser without the API, reduced motion, or a click that opens a new
 * tab or window.
 */
export interface MorphClick {
  /** document.startViewTransition exists. */
  supported: boolean;
  /** motionDuration("base") is 0 (prefers-reduced-motion). */
  reducedMotion: boolean;
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}

export function shouldMorph(click: MorphClick): boolean {
  return (
    click.supported &&
    !click.reducedMotion &&
    !click.defaultPrevented &&
    click.button === 0 &&
    !click.metaKey &&
    !click.ctrlKey &&
    !click.shiftKey &&
    !click.altKey
  );
}

/** The view-transition-name for a morphing part ("avatar", "amount"). */
export function morphName(part: string): string {
  return `plan-${part}`;
}

/*
 * Route changes (components/page-transitions.tsx). The old page slides out
 * and the new one slides in from the side you're moving toward. Which side
 * that is comes from where the pages sit in the app, or, for the browser's
 * back and forward buttons, from this tab's history.
 */

export type NavDirection = "forward" | "back";

/** The app's pages, in navigation order (the sidebar's, top to bottom). */
export const PAGE_ORDER = [
  "/",
  "/plans",
  "/calendar",
  "/paycheck",
  "/subscriptions",
  "/loans",
  "/settings",
  "/account",
  "/data",
  "/about",
] as const;

/** Pages below a section: a plan, a new plan, an edit, a loan, a password reset. */
const SUB_PAGES = ["/plans/new", "/plans/view", "/plans/edit", "/loans/view", "/account/reset"];

/** True for a page of this app (not a file such as the paper's PDF). */
export function isAppPage(pathname: string): boolean {
  return (
    (PAGE_ORDER as readonly string[]).includes(pathname) ||
    SUB_PAGES.includes(pathname)
  );
}

function sectionIndex(pathname: string): number {
  if (pathname === "/") return 0;
  return PAGE_ORDER.findIndex(
    (p) => p !== "/" && (pathname === p || pathname.startsWith(`${p}/`)),
  );
}

/**
 * The direction of a link from `from` to `to`: into a page under the
 * current one is forward, out to the page above is back; otherwise it
 * follows the navigation order (down the sidebar is forward).
 */
export function linkDirection(from: string, to: string): NavDirection {
  if (to.startsWith(`${from}/`)) return "forward";
  if (from.startsWith(`${to}/`)) return "back";
  const a = sectionIndex(from);
  const b = sectionIndex(to);
  if (a >= 0 && b >= 0 && a !== b) return b > a ? "forward" : "back";
  return "forward";
}

/** A click on a link, and the pages it goes between. */
export interface PageClick extends MorphClick {
  /** The link opens elsewhere: a target other than _self, or download. */
  opensElsewhere: boolean;
  sameOrigin: boolean;
  fromPath: string;
  toPath: string;
}

/**
 * When a link click becomes an animated route change. Anything else is an
 * ordinary navigation: no View Transitions API, reduced motion, a click
 * that opens a new tab or window, another site, a file, or a change within
 * the same page (calendar months, plan tabs).
 */
export function shouldPageTransition(click: PageClick): boolean {
  return (
    shouldMorph(click) &&
    !click.opensElsewhere &&
    click.sameOrigin &&
    click.fromPath !== click.toPath &&
    isAppPage(click.toPath)
  );
}

/**
 * This tab's history, so the back and forward buttons know which way they
 * went (popstate doesn't say). Entries are pages (paths).
 */
export class HistoryTrail {
  private entries: string[];
  private index = 0;

  constructor(start: string) {
    this.entries = [start];
  }

  /** A new page: drops anything ahead (as the browser does). */
  push(url: string) {
    if (this.entries[this.index] === url) return;
    this.entries = [...this.entries.slice(0, this.index + 1), url];
    this.index += 1;
  }

  /**
   * The browser moved to `url` with back or forward. Unknown entries (from
   * before this page loaded) count as back.
   */
  traverse(url: string): NavDirection {
    if (this.entries[this.index + 1] === url) {
      this.index += 1;
      return "forward";
    }
    if (this.entries[this.index - 1] === url) {
      this.index -= 1;
    } else {
      this.entries = [url, ...this.entries.slice(this.index)];
      this.index = 0;
    }
    return "back";
  }

  /** The URL this trail thinks is current. */
  get current(): string {
    return this.entries[this.index];
  }
}
