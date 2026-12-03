import { describe, expect, it } from "vitest";
import {
  HistoryTrail,
  linkDirection,
  morphName,
  shouldMorph,
  shouldPageTransition,
  type MorphClick,
  type PageClick,
} from "@/lib/view-transition";

const click: MorphClick = {
  supported: true,
  reducedMotion: false,
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  defaultPrevented: false,
};

describe("shouldMorph", () => {
  it("morphs a plain click where the API exists", () => {
    expect(shouldMorph(click)).toBe(true);
  });

  it("navigates normally without the View Transitions API", () => {
    expect(shouldMorph({ ...click, supported: false })).toBe(false);
  });

  it("navigates normally with reduced motion", () => {
    expect(shouldMorph({ ...click, reducedMotion: true })).toBe(false);
  });

  it.each(["metaKey", "ctrlKey", "shiftKey", "altKey"] as const)(
    "leaves %s clicks (new tab or window) to the browser",
    (key) => {
      expect(shouldMorph({ ...click, [key]: true })).toBe(false);
    },
  );

  it("ignores middle clicks and clicks already handled", () => {
    expect(shouldMorph({ ...click, button: 1 })).toBe(false);
    expect(shouldMorph({ ...click, defaultPrevented: true })).toBe(false);
  });
});

describe("morphName", () => {
  it("names the shared parts", () => {
    expect(morphName("avatar")).toBe("plan-avatar");
    expect(morphName("amount")).toBe("plan-amount");
  });
});

describe("linkDirection", () => {
  it("is forward into a page under the current one, back out of it", () => {
    expect(linkDirection("/plans", "/plans/view")).toBe("forward");
    expect(linkDirection("/plans/view", "/plans")).toBe("back");
  });

  it("follows the sidebar's order between sections", () => {
    expect(linkDirection("/", "/calendar")).toBe("forward");
    expect(linkDirection("/paycheck", "/plans")).toBe("back");
    expect(linkDirection("/calendar", "/settings")).toBe("forward");
    expect(linkDirection("/about", "/")).toBe("back");
    // A plan page counts as Plans.
    expect(linkDirection("/plans/view", "/calendar")).toBe("forward");
    expect(linkDirection("/calendar", "/plans/edit")).toBe("back");
  });

  it("is forward between pages of the same section", () => {
    expect(linkDirection("/plans/view", "/plans/edit")).toBe("forward");
  });
});

describe("shouldPageTransition", () => {
  const page: PageClick = {
    ...click,
    opensElsewhere: false,
    sameOrigin: true,
    fromPath: "/",
    toPath: "/plans",
  };

  it("animates a plain click to another page of the app", () => {
    expect(shouldPageTransition(page)).toBe(true);
    expect(shouldPageTransition({ ...page, toPath: "/plans/view" })).toBe(true);
  });

  it("falls back to a normal navigation when unsupported or with reduced motion", () => {
    expect(shouldPageTransition({ ...page, supported: false })).toBe(false);
    expect(shouldPageTransition({ ...page, reducedMotion: true })).toBe(false);
  });

  it("leaves Cmd/Ctrl-click, new windows and other buttons to the browser", () => {
    expect(shouldPageTransition({ ...page, metaKey: true })).toBe(false);
    expect(shouldPageTransition({ ...page, ctrlKey: true })).toBe(false);
    expect(shouldPageTransition({ ...page, button: 1 })).toBe(false);
    expect(shouldPageTransition({ ...page, opensElsewhere: true })).toBe(false);
  });

  it("skips same-page changes, other sites and files", () => {
    expect(shouldPageTransition({ ...page, toPath: "/" })).toBe(false);
    expect(shouldPageTransition({ ...page, sameOrigin: false })).toBe(false);
    expect(shouldPageTransition({ ...page, toPath: "/bnpl-paper.pdf" })).toBe(false);
    expect(shouldPageTransition({ ...page, toPath: "/not-a-page" })).toBe(false);
  });
});

describe("HistoryTrail", () => {
  it("tells back from forward", () => {
    const trail = new HistoryTrail("/");
    trail.push("/plans");
    trail.push("/plans/view?id=a");
    expect(trail.traverse("/plans")).toBe("back");
    expect(trail.traverse("/")).toBe("back");
    expect(trail.traverse("/plans")).toBe("forward");
    expect(trail.current).toBe("/plans");
  });

  it("drops the pages ahead after a new navigation", () => {
    const trail = new HistoryTrail("/");
    trail.push("/plans");
    trail.traverse("/");
    trail.push("/calendar");
    expect(trail.traverse("/plans")).toBe("back");
    expect(trail.current).toBe("/plans");
  });

  it("counts an unknown entry (from before the page loaded) as back", () => {
    const trail = new HistoryTrail("/plans");
    expect(trail.traverse("/about")).toBe("back");
    expect(trail.current).toBe("/about");
    expect(trail.traverse("/plans")).toBe("forward");
  });

  it("ignores a push of the page it's already on", () => {
    const trail = new HistoryTrail("/");
    trail.push("/");
    expect(trail.traverse("/x")).toBe("back");
  });
});
