import { describe, expect, it } from "vitest";
import {
  newPassphraseError,
  normalizePassphrase,
  PASSPHRASE_MIN,
  passphraseError,
  passphraseWarning,
} from "@/lib/passphrase";

describe("choosing a sync passphrase", () => {
  it("needs 12 characters, not counting spaces at the ends", () => {
    expect(PASSPHRASE_MIN).toBe(12);
    expect(newPassphraseError("")).toBe("Choose a passphrase.");
    expect(newPassphraseError("     ")).toBe("Choose a passphrase.");
    expect(newPassphraseError("elevenchars")).toBe("Use at least 12 characters.");
    expect(newPassphraseError("elevenchars   ")).toBe("Use at least 12 characters.");
    expect(newPassphraseError("twelve chars")).toBeUndefined();
  });

  it("counts characters, not bytes or halves of an emoji", () => {
    expect(newPassphraseError("🦊🐢🚲🎧🧦🌵🥕🪁🧊🎻🧭")).toBe("Use at least 12 characters.");
    expect(newPassphraseError("🦊🐢🚲🎧🧦🌵🥕🪁🧊🎻🧭🪴")).toBeUndefined();
  });

  it("has no upper limit that would cut one short", () => {
    expect(newPassphraseError("long ".repeat(200))).toBeUndefined();
  });

  it("asks for one when unlocking, and leaves being wrong to the key", () => {
    expect(passphraseError(" ")).toBe("Enter your sync passphrase.");
    expect(passphraseError("short")).toBeUndefined();
  });
});

describe("the same passphrase on another keyboard", () => {
  it("reads accents typed as one character or two the same", () => {
    expect(normalizePassphrase("cafe\u0301 au lait")).toBe(normalizePassphrase("café au lait"));
  });

  it("ignores a space added at either end, and keeps the ones inside", () => {
    expect(normalizePassphrase(" four  loose words here ")).toBe("four  loose words here");
  });

  it("keeps capitals", () => {
    expect(normalizePassphrase("Aa")).toBe("Aa");
  });
});

describe("warning about an obvious one", () => {
  const weak = [
    "aaaaaaaaaaaa",
    "abababababab",
    "111111111111",
    "123456789012",
    "098765432109",
    "803-555-0142 9",
    "12/24/2026 12/25/2026",
    "abcdefghijklm",
    "qwertyuiop12",
    "qwertyqwerty",
    "asdfghjkl;'#",
    "1q2w3e4r5t6y",
    "passwordpassword",
    "Password1234",
    "Password123!",
    "P@ssw0rd2026",
    "p4ssw0rd!2024",
    "pass-word-1234",
    "letmein12345",
    "iloveyou2026",
    "Summer2026!!",
    "December2026",
    "monkeymonkey1",
    "football2024!",
    "correct horse battery staple",
    "stacked12345",
    "hellohello12",
  ];
  for (const one of weak) {
    it(`warns about ${one}`, () => {
      expect(passphraseWarning(one)).toMatch(/easy to guess/);
    });
  }

  const fine = [
    "orbit lantern pickle granite",
    "Violet-Teapot-Runs-Uphill",
    "nine purple otters filed taxes",
    "x7Kq!vR2mZp9",
    "understudy liberty wander first",
    "mi abuela baila tango",
    "蓝色的大象在图书馆里跳舞吃面",
  ];
  for (const one of fine) {
    it(`says nothing about ${one}`, () => {
      expect(newPassphraseError(one)).toBeUndefined();
      expect(passphraseWarning(one)).toBeUndefined();
    });
  }

  it("knows the account's own email", () => {
    expect(passphraseWarning("jamie.rivera99", "jamie.rivera99@example.com")).toMatch(/guess/);
    expect(passphraseWarning("JamieRivera2026", "jamie.rivera99@example.com")).toMatch(/guess/);
    expect(passphraseWarning("jamie.rivera99", "someone@example.com")).toBeUndefined();
  });

  it("waits until it's long enough to be one", () => {
    expect(passphraseWarning("password")).toBeUndefined();
    expect(passphraseWarning("")).toBeUndefined();
  });

  it("stays quick on something enormous", () => {
    const start = performance.now();
    passphraseWarning("ab1!".repeat(50_000));
    expect(performance.now() - start).toBeLessThan(500);
  });
});
