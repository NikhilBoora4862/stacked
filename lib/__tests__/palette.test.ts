import { describe, expect, it } from "vitest";
import { filterPalette, moveActive, paletteItems } from "@/lib/palette";

const items = paletteItems([
  { id: "b", merchant: "Zara", provider: "klarna" },
  { id: "a", merchant: "Café Nero", provider: "afterpay" },
]);

describe("paletteItems", () => {
  it("lists pages, then actions, then plans by store", () => {
    expect(items[0]).toMatchObject({ label: "Dashboard", href: "/" });
    expect(items.find((i) => i.id === "add-plan")).toMatchObject({ href: "/plans/new", shortcut: "N" });
    expect(items.filter((i) => i.group === "Plans").map((i) => i.label)).toEqual(["Café Nero", "Zara"]);
    expect(items.at(-1)?.href).toBe("/plans/view?id=b");
  });

  it("goes to Settings and switches the theme", () => {
    expect(items.find((i) => i.label === "Settings")).toMatchObject({
      group: "Go to",
      href: "/settings",
    });
    expect(
      items.filter((i) => i.label.startsWith("Theme:")).map((i) => [i.label, i.action]),
    ).toEqual([
      ["Theme: System", "theme-system"],
      ["Theme: Light", "theme-light"],
      ["Theme: Dark", "theme-dark"],
    ]);
  });

  it("imports a statement", () => {
    expect(items.find((i) => i.id === "import-statement")).toMatchObject({ group: "Actions", label: "Import a statement", href: "/import" });
    expect(filterPalette(items, "bank statement")[0].label).toBe("Import a statement");
  });

  it("offers Exit sample data only while sample data is on", () => {
    expect(items.some((i) => i.action === "exit-sample-data")).toBe(false);
    const demo = paletteItems([], { sampleData: true });
    expect(demo.find((i) => i.action === "exit-sample-data")).toMatchObject({
      group: "Actions",
      label: "Exit sample data",
    });
    expect(filterPalette(demo, "exit")[0].label).toBe("Exit sample data");
  });
});

describe("filterPalette", () => {
  const labels = (q: string) => filterPalette(items, q).map((i) => i.label);

  it("lists everything for an empty query", () => {
    expect(filterPalette(items, "  ")).toHaveLength(items.length);
  });

  it("matches labels, providers and keywords, ignoring case and accents", () => {
    expect(labels("cafe")).toEqual(["Café Nero"]);
    expect(labels("KLARNA")).toEqual(["Zara"]);
    expect(labels("home")).toEqual(["Dashboard"]);
    expect(labels("zz")).toEqual([]);
  });

  it("needs every word, and puts labels starting with the query first", () => {
    expect(labels("export backup")).toEqual(["Export data"]);
    expect(labels("pay")[0]).toBe("Paycheck");
    expect(labels("dark mode")).toEqual(["Theme: Dark"]);
  });
});

describe("moveActive", () => {
  it("wraps with the arrows and jumps with Home/End", () => {
    expect(moveActive("ArrowDown", 2, 3)).toBe(0);
    expect(moveActive("ArrowUp", 0, 3)).toBe(2);
    expect(moveActive("Home", 2, 3)).toBe(0);
    expect(moveActive("End", 0, 3)).toBe(2);
    expect(moveActive("Enter", 0, 3)).toBeNull();
    expect(moveActive("ArrowDown", -1, 0)).toBe(-1);
  });
});
