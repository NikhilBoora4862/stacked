/*
 * The sync passphrase: what counts as one, and when to say it's a weak one.
 * It never leaves the device, so no server can check it. This does.
 */

export const PASSPHRASE_MIN = 12;

/**
 * The same passphrase however it was typed: accents in one form, and no
 * space before or after (phone keyboards like to add one).
 */
export function normalizePassphrase(value: string): string {
  return value.normalize("NFKC").trim();
}

/** What's wrong with a passphrase being chosen, or undefined. */
export function newPassphraseError(value: string): string | undefined {
  const passphrase = normalizePassphrase(value);
  if (!passphrase) return "Choose a passphrase.";
  if ([...passphrase].length < PASSPHRASE_MIN) {
    return `Use at least ${PASSPHRASE_MIN} characters.`;
  }
  return undefined;
}

/** What's wrong with a passphrase being typed to unlock, or undefined. */
export function passphraseError(value: string): string | undefined {
  return normalizePassphrase(value) ? undefined : "Enter your sync passphrase.";
}

export const WEAK_PASSPHRASE =
  "This would be easy to guess. Four or five unrelated words are stronger, and easier to remember.";

/** Neighbours on a keyboard, in the alphabet and in counting, both ways. */
const RUNS = [
  "abcdefghijklmnopqrstuvwxyz",
  "01234567890",
  "qwertyuiop",
  "asdfghjkl",
  "zxcvbnm",
  "1q2w3e4r5t6y7u8i9o0p",
  "1qaz2wsx3edc4rfv5tgb6yhn7ujm",
].flatMap((run) => [run, [...run].reverse().join("")]);

/** The words leaked passwords are mostly made of, and this app's own. */
const COMMON = `
  password passphrase passcode passwort letmein welcome iloveyou loveyou azerty
  admin login master changeme default secret access unlock whatever trustno
  thisismy monkey dragon tiger sunshine princess superman batman pokemon starwars
  football baseball basketball soccer hockey freedom shadow computer internet
  michael jordan charlie ashley jessica daniel hello love
  spring summer autumn winter january february march april june july august
  september october november december
  monday tuesday wednesday thursday friday saturday sunday
  stacked sync money paycheck klarna afterpay affirm
  correct horse battery staple
`
  .trim()
  .split(/\s+/)
  // Longest first, so "iloveyou" goes before "love".
  .sort((a, b) => b.length - a.length);

const LOOKALIKES: Record<string, string> = {
  "0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i",
};

/** How many characters are left once every guessable part is taken out. */
function unguessable(text: string, words: string[]): number {
  let rest = text.replace(/[^\p{L}\p{N}\p{Extended_Pictographic}]+/gu, "");
  for (const word of words) rest = rest.replaceAll(word, "");
  rest = rest.replace(/(19|20)\d\d/g, "");
  let count = 0;
  for (let i = 0; i < rest.length; ) {
    let run = 1;
    while (
      i + run < rest.length &&
      (rest[i + run] === rest[i] || RUNS.some((r) => r.includes(rest.slice(i, i + run + 1))))
    ) {
      run++;
    }
    // "abc", "321" and "aaa" say no more than one character does.
    count += run >= 3 ? 1 : run;
    i += run;
  }
  return count;
}

/**
 * Says so when a passphrase matches an obvious pattern: one thing repeated,
 * only digits, or little besides common words, years, runs like "12345" or
 * the account's own email. A warning, never a block: it can't know what's
 * strong, only spot what's plainly weak.
 */
export function passphraseWarning(value: string, email = ""): string | undefined {
  const text = normalizePassphrase(value).toLowerCase().slice(0, 200);
  if (newPassphraseError(text)) return undefined;

  const name = email.toLowerCase().split("@")[0];
  const own = [name, ...name.split(/[^a-z]+/)].filter((part) => part.length >= 3);
  const words = [...own, ...COMMON];

  const plain = text.replace(/[013457@$!]/g, (c) => LOOKALIKES[c]);
  const repeated = /^(.{1,11}?)\1+$/u.test(text.replace(/\s+/g, ""));
  const weak =
    repeated ||
    /^[\d\s\p{P}]+$/u.test(text) ||
    new Set(text).size <= 4 ||
    Math.min(unguessable(text, words), unguessable(plain, words)) < 6;
  return weak ? WEAK_PASSPHRASE : undefined;
}
