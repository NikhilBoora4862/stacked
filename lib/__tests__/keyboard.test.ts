import { describe, expect, it } from "vitest";
import {
  isBareKey,
  isPaletteShortcut,
  isTypingTarget,
  isUndoShortcut,
} from "@/lib/keyboard";

describe("isTypingTarget", () => {
  it.each([
    [{ tagName: "INPUT", type: "text" }, true],
    [{ tagName: "input", type: "search" }, true],
    [{ tagName: "INPUT" }, true],
    [{ tagName: "TEXTAREA" }, true],
    [{ tagName: "SELECT" }, true],
    [{ tagName: "DIV", isContentEditable: true }, true],
    [{ tagName: "INPUT", type: "checkbox" }, false],
    [{ tagName: "INPUT", type: "button" }, false],
    [{ tagName: "BUTTON" }, false],
    [{ tagName: "BODY" }, false],
    [null, false],
  ])("%o → %s", (target, typing) => {
    expect(isTypingTarget(target)).toBe(typing);
  });
});

describe("shortcuts", () => {
  it("opens the palette with Cmd+K or Ctrl+K only", () => {
    expect(isPaletteShortcut({ key: "k", metaKey: true })).toBe(true);
    expect(isPaletteShortcut({ key: "K", ctrlKey: true })).toBe(true);
    expect(isPaletteShortcut({ key: "k" })).toBe(false);
    expect(isPaletteShortcut({ key: "k", metaKey: true, altKey: true })).toBe(false);
  });

  it("undoes with Cmd/Ctrl+Z but not with Shift (redo)", () => {
    expect(isUndoShortcut({ key: "z", ctrlKey: true })).toBe(true);
    expect(isUndoShortcut({ key: "z", metaKey: true, shiftKey: true })).toBe(false);
    expect(isUndoShortcut({ key: "z" })).toBe(false);
  });

  it("takes N and ? only without Cmd, Ctrl or Alt", () => {
    expect(isBareKey({ key: "n" }, "n")).toBe(true);
    expect(isBareKey({ key: "n", metaKey: true }, "n")).toBe(false);
    expect(isBareKey({ key: "?", shiftKey: true }, "?")).toBe(true);
    expect(isBareKey({ key: "N" }, "n")).toBe(false);
  });
});
