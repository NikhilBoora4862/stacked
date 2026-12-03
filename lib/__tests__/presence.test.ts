import { describe, expect, it } from "vitest";
import { dropLeaving, mergePresence, type Present } from "@/lib/presence";

const key = (s: string) => s;
const show = (...keys: string[]): Present<string>[] =>
  keys.map((k) => ({ key: k, item: k, leaving: false }));
const view = (list: Present<string>[]) =>
  list.map((e) => (e.leaving ? `-${e.key}` : e.key));

describe("mergePresence", () => {
  it("shows the current items in order", () => {
    expect(view(mergePresence([], ["a", "b"], key))).toEqual(["a", "b"]);
  });

  it("keeps a removed item where it was, marked leaving", () => {
    expect(view(mergePresence(show("a", "b", "c"), ["a", "c"], key))).toEqual([
      "a",
      "-b",
      "c",
    ]);
  });

  it("keeps a removed first or last item in place", () => {
    expect(view(mergePresence(show("a", "b"), ["b"], key))).toEqual(["-a", "b"]);
    expect(view(mergePresence(show("a", "b"), ["a"], key))).toEqual(["a", "-b"]);
  });

  it("keeps several removed items in their order", () => {
    expect(view(mergePresence(show("a", "b", "c", "d"), ["d"], key))).toEqual([
      "-a",
      "-b",
      "-c",
      "d",
    ]);
  });

  it("adds new items without marking anything", () => {
    expect(view(mergePresence(show("a"), ["a", "b"], key))).toEqual(["a", "b"]);
  });

  it("brings back an item that returns while leaving (Undo)", () => {
    const leaving = mergePresence(show("a", "b"), ["a"], key);
    expect(view(mergePresence(leaving, ["a", "b"], key))).toEqual(["a", "b"]);
  });

  it("keeps an item that's already leaving, leaving", () => {
    const leaving = mergePresence(show("a", "b", "c"), ["a", "c"], key);
    expect(view(mergePresence(leaving, ["c"], key))).toEqual(["-a", "-b", "c"]);
  });

  it("uses the latest data for current items", () => {
    const merged = mergePresence(
      [{ key: "a", item: { id: "a", v: 1 }, leaving: false }],
      [{ id: "a", v: 2 }],
      (x) => x.id,
    );
    expect(merged[0].item.v).toBe(2);
  });
});

describe("dropLeaving", () => {
  it("removes the items that have left", () => {
    const merged = mergePresence(show("a", "b"), ["b"], key);
    expect(view(dropLeaving(merged))).toEqual(["b"]);
  });
});
