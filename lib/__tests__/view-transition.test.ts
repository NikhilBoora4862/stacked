import { describe, expect, it } from "vitest";
import { morphName, shouldMorph, type MorphClick } from "@/lib/view-transition";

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
