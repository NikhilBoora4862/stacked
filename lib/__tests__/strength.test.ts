import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { dictionary } from "@zxcvbn-ts/language-common";
import { describe, expect, it } from "vitest";
import { isStrong } from "@/lib/strength";

/** Picks that look random and are the same every time. */
function picker(seed: number) {
  return (from: ArrayLike<string>): string => {
    seed = (seed * 48_271) % 2_147_483_647;
    return from[seed % from.length];
  };
}

const weakOnes = (made: string[]) => made.filter((one) => !isStrong(one, "jamie@example.com"));
const many = (make: () => string) => Array.from({ length: 250 }, make);

describe("too easy to guess", () => {
  it.each([
    // One or two words, whatever is put around them.
    "elephant2024!",
    "elephant giraffe",
    "elephant giraffe!",
    "Elephant-Giraffe-2024",
    "ElephantGiraffe2024!",
    "elephant & giraffe & 99",
    "elephant giraffe elephant giraffe",
    "Elephant elephant ELEPHANT giraffe",
    "Jacket Abandon 1957",
    // A name and a year.
    "Maria Johnson 1987",
    "JamesWilson1990!",
    "michelle & david 2012",
    // Three everyday words.
    "hotel scene morning",
    "i love my dog",
    // Things people say in order.
    "one two three four five",
    "onetwothreefourfive",
    "Monday-Tuesday-Wednesday-Thursday-Friday",
    "red orange yellow green blue",
    "north south east west",
    // Worth enough guesses word by word, but not as a whole: 3 out of 4.
    "eight ten six twenty coffee",
    // Letters swapped for digits, patterns on a keyboard, dates.
    "3l3ph4nt g1r4ff3",
    "qwertyuiopasdfghjkl",
    "12/24/2026 12/25/2026",
  ])("%s", (one) => {
    expect(isStrong(one, "")).toBe(false);
  });
});

describe("hard to guess", () => {
  const words = dictionary["diceware-common"];

  it.each([" ", "-", ".", ""])("any five random words, with %j between them", (between) => {
    const pick = picker(1);
    const five = () => Array.from({ length: 5 }, () => pick(words)).join(between);
    expect(weakOnes(many(five))).toEqual([]);
  });

  it("everyday words from different groups, which come in no order", () => {
    const pick = picker(2);
    const groups = [
      ["red", "blue", "green", "yellow", "orange", "black", "white"],
      ["tiger", "rabbit", "dragon", "snake", "horse", "monkey", "dog", "pig"],
      ["two", "three", "four", "six", "eight", "nine", "twelve"],
      ["mercury", "venus", "mars", "saturn", "neptune"],
      ["monday", "friday", "march", "april", "december", "winter", "summer"],
    ];
    const five = () => groups.map((group) => pick(group)).join(" ");
    expect(weakOnes(many(five))).toEqual([]);
  });

  it("what a password manager makes", () => {
    const pick = picker(3);
    const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const run = (length: number, from: string) =>
      Array.from({ length }, () => pick(from)).join("");
    expect(weakOnes(many(() => run(16, letters)))).toEqual([]);
    expect(weakOnes(many(() => run(20, `${letters}!@#$%^&*()-_=+[]{};:,.?`)))).toEqual([]);
    const apple = () => [6, 6, 6].map((length) => run(length, letters)).join("-");
    expect(weakOnes(many(apple))).toEqual([]);
  });

  it.each(["x7Kq!vR2mZp9", "orbit lantern pickle granite", "mi abuela baila tango"])("%s", (one) => {
    expect(isStrong(one, "")).toBe(true);
  });
});

describe("the account's email", () => {
  const email = "quillon.zebrowska99@northfen.example";

  it.each([
    "quillon.zebrowska99@northfen.example",
    "quillon zebrowska",
    "ZebrowskaNorthfen",
    "Northfen-Quillon-2026!",
    "zebrowska elephant",
  ])("counts as known, whole or in pieces: %s", (one) => {
    expect(isStrong(one, email)).toBe(false);
    expect(isStrong(one, "someone@else.example")).toBe(true);
  });
});

describe("whatever is typed", () => {
  it("answers quickly, even for something enormous", () => {
    const pick = picker(4);
    const words = dictionary["diceware-common"];
    // No two the same, so none can be skipped.
    const long = Array.from({ length: 40_000 }, (_, i) => `${pick(words)}${i}`).join(" ");
    expect(long.length).toBeGreaterThan(200_000);
    const start = performance.now();
    expect(isStrong(long, "jamie@example.com")).toBe(true);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("never throws, because the form asks while it draws the page", () => {
    const pick = picker(5);
    const odd = ["\ud83d", "\udc00", "\0", "\u200b", "\u202e", "\n", "e\u0301", "İ", "👨‍👩‍👧", "漢", "$&", "\\", "__proto__", "constructor", "-", "0", " "];
    for (let i = 0; i < 1000; i++) {
      const one = Array.from({ length: 1 + (i % 12) }, () => pick(odd)).join("");
      expect(typeof isStrong(one, one)).toBe("boolean");
    }
  });
});

it("has nothing in it that could send or keep a passphrase", () => {
  const files = [
    "lib/strength.ts",
    "components/sync/use-strength.ts",
    ...globSync("node_modules/{@zxcvbn-ts/*,fastest-levenshtein}/**/*.{js,cjs,mjs}"),
  ];
  expect(files.length).toBeGreaterThan(50);
  const reaches =
    /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|localStorage|sessionStorage|indexedDB|postMessage)\b/;
  expect(files.filter((file) => reaches.test(readFileSync(join(process.cwd(), file), "utf8")))).toEqual([]);
});
