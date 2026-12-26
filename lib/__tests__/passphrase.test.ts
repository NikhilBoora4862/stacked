import { describe, expect, it } from "vitest";
import {
  newPassphraseError,
  normalizePassphrase,
  PASSPHRASE_MIN,
  passphraseError,
} from "@/lib/passphrase";
import { isStrong } from "@/lib/strength";

/** What the form says, with the real strength check. */
const errorFor = (value: string, email = "") => newPassphraseError(value, email, isStrong);

describe("choosing a sync passphrase", () => {
  it("needs 12 characters, not counting spaces at the ends", () => {
    expect(PASSPHRASE_MIN).toBe(12);
    expect(errorFor("")).toBe("Choose a passphrase.");
    expect(errorFor("     ")).toBe("Choose a passphrase.");
    expect(errorFor("elevenchars")).toBe("Use at least 12 characters.");
    expect(errorFor("elevenchars   ")).toBe("Use at least 12 characters.");
    expect(errorFor("x7Kq!vR2mZp")).toBe("Use at least 12 characters.");
    expect(errorFor("x7Kq!vR2mZp9")).toBeUndefined();
  });

  it("counts characters, not bytes or halves of an emoji", () => {
    expect(errorFor("🦊🐢🚲🎧🧦🌵🥕🪁🧊🎻🧭")).toBe("Use at least 12 characters.");
    expect(errorFor("🦊🐢🚲🎧🧦🌵🥕🪁🧊🎻🧭🪴")).toBeUndefined();
  });

  it("has no upper limit that would cut one short", () => {
    expect(errorFor("orbit lantern pickle granite ".repeat(40))).toBeUndefined();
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

describe("refusing an obvious one", () => {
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
    "hahahaha1234",
    "aabbccddeeff",
    "a1b2c3d4e5f6",
    "+1 (803) 555-0142",
    "P@ssw0rd123456",
    "P@ssw0rd!2024!",
    "p455w0rd123456",
    "<password>:{1234}",
    "!@#$%^&*()_+",
    "1qaz!QAZ2wsx@WSX",
  ];
  for (const one of weak) {
    it(`refuses ${one}`, () => {
      expect(errorFor(one)).toMatch(/easy to guess/);
      // Whatever the strength check says: a few of these get its top score.
      expect(newPassphraseError(one, "", () => true)).toMatch(/easy to guess/);
    });
  }

  it("never applies to unlocking, where one chosen earlier has to work", () => {
    for (const one of weak) expect(passphraseError(one), one).toBeUndefined();
  });

  const fine = [
    "orbit lantern pickle granite",
    "Violet-Teapot-Runs-Uphill",
    "nine purple otters filed taxes",
    "x7Kq!vR2mZp9",
    "understudy liberty wander first",
    "mi abuela baila tango",
    "मेरी बिल्ली नाचती है",
    "蓝色的大象在图书馆里跳舞吃面",
    "f/,@Hl^5A;|z",
  ];
  for (const one of fine) {
    it(`accepts ${one}`, () => {
      expect(errorFor(one)).toBeUndefined();
    });
  }

  it("lets five different words through, however common each one is", () => {
    for (const five of [
      "monkey dragon tiger sunshine princess",
      "Hello-Tiger-Summer-Football-Dragon",
      "tigerfridayspringjunefox",
      "red eight mercury four december",
    ]) {
      expect(errorFor(five), five).toBeUndefined();
    }
  });

  it("isn't taken in by five that aren't words, or aren't different", () => {
    for (const five of [
      "abc def ghi jkl mno",
      "aaa bbb ccc ddd eee",
      "qwe rty uio asd fgh",
      "monkey monkey dragon dragon tiger",
      // Two are too short to say anything.
      "this is my secret password",
    ]) {
      expect(errorFor(five), five).toMatch(/easy to guess/);
      expect(newPassphraseError(five, "", () => true), five).toMatch(/easy to guess/);
    }
  });

  it("leaves it to the strength check to see that five come in order", () => {
    for (const five of ["one two three four five", "mondaytuesdaywednesdaythursdayfriday"]) {
      expect(errorFor(five), five).toMatch(/easy to guess/);
      expect(newPassphraseError(five, "", () => true), five).toBeUndefined();
    }
  });

  it("asks the strength check about the rest, and does what it says", () => {
    const asked: string[][] = [];
    const says = (answer: boolean) => (passphrase: string, email: string) => {
      asked.push([passphrase, email]);
      return answer;
    };
    const typed = " orbit lantern pickle granite ";
    expect(newPassphraseError(typed, "jamie@example.com", says(true))).toBeUndefined();
    expect(newPassphraseError(typed, "jamie@example.com", says(false))).toMatch(/easy to guess/);
    const asItIsUsed = ["orbit lantern pickle granite", "jamie@example.com"];
    expect(asked).toEqual([asItIsUsed, asItIsUsed]);
  });

  it("leaves what a password manager makes alone", () => {
    // Any printable character, in an order that looks random and never changes.
    let seed = 1;
    const next = () => (seed = (seed * 48_271) % 2_147_483_647);
    const made = Array.from({ length: 3000 }, () =>
      Array.from({ length: 14 }, () => String.fromCharCode(33 + (next() % 94))).join(""),
    );
    expect(new Set(made).size).toBe(3000);
    expect(made.filter((one) => errorFor(one))).toEqual([]);
  });

  it("knows the account's own email", () => {
    expect(errorFor("jamie.rivera99", "jamie.rivera99@example.com")).toMatch(/guess/);
    expect(errorFor("JamieRivera2026", "jamie.rivera99@example.com")).toMatch(/guess/);
    for (const one of ["quillon zebrowska", "Zebrowska99Northfen!"]) {
      expect(errorFor(one, "quillon.zebrowska@northfen.example"), one).toMatch(/guess/);
      expect(errorFor(one, "someone@example.com"), one).toBeUndefined();
    }
  });

  it("asks for the length first", () => {
    expect(errorFor("password")).toBe("Use at least 12 characters.");
    expect(errorFor("")).toBe("Choose a passphrase.");
  });

  it("stays quick on something enormous", () => {
    const start = performance.now();
    errorFor("ab1!".repeat(50_000));
    expect(performance.now() - start).toBeLessThan(500);
  });
});
