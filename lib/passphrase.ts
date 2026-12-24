/*
 * The sync passphrase: what counts as one, and which are too easy to guess.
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

/** What's wrong with a passphrase being chosen, or undefined. An obvious one is refused. */
export function newPassphraseError(value: string, email = ""): string | undefined {
  const passphrase = normalizePassphrase(value);
  if (!passphrase) return "Choose a passphrase.";
  if ([...passphrase].length < PASSPHRASE_MIN) {
    return `Use at least ${PASSPHRASE_MIN} characters.`;
  }
  return isObvious(passphrase, email) ? WEAK_PASSPHRASE : undefined;
}

/**
 * What's wrong with a passphrase being typed to unlock, or undefined. Never
 * that it's weak: one chosen before those were refused still has to work.
 */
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
  "a1b2c3d4e5f6g7h8i9j0",
  "1a2b3c4d5e6f7g8h9i0j",
  // The symbol keys on their own, without Shift and with it.
  "`-=[]\\;',./",
  '~!@#$%^&*()_+{}|:"<>?',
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

const YEAR = /(19|20)\d\d/g;
const REPEAT = /(.{1,11}?)\1+/gu;
const SYMBOL = /[^\p{L}\p{N}\p{Extended_Pictographic}]/gu;

/** Cuts runs like "12345" and "qwerty" down to one character: they say no more than it does. */
function withoutRuns(text: string): string {
  let left = "";
  for (let i = 0; i < text.length; ) {
    let run = 1;
    while (i + run < text.length && RUNS.some((r) => r.includes(text.slice(i, i + run + 1)))) run++;
    left += text.slice(i, run >= 3 ? i + 1 : i + run);
    i += run;
  }
  return left;
}

/** How many characters are left once every guessable part is taken out. */
function unguessable(text: string, words: string[]): number {
  let rest = text.replace(SYMBOL, "");
  for (const word of words) rest = rest.replaceAll(word, "");
  rest = withoutRuns(rest.replace(YEAR, "").replace(REPEAT, "$1"));
  // One or two symbols are decoration, as in "Password123!". More kinds than
  // that are what a password manager makes, so they count.
  const symbols = withoutRuns([...new Set(text.match(SYMBOL))].join(""));
  return rest.length + Math.max(0, symbols.length - 2);
}

/**
 * Whether a passphrase matches an obvious pattern: one thing repeated, only
 * digits, or little besides common words, years, runs like "12345" or the
 * account's own email. It can't tell what's strong, only what's plainly weak.
 */
function isObvious(passphrase: string, email: string): boolean {
  const text = passphrase.toLowerCase().slice(0, 200).replace(/\s+/g, "");

  const name = email.toLowerCase().split("@")[0];
  const own = [name, ...name.split(/[^a-z]+/)].filter((part) => part.length >= 3);
  const words = [...own, ...COMMON];

  // "p4ssw0rd" says "password". Years and counting come out first, while
  // they still look like themselves.
  const plain = text
    .replace(YEAR, "")
    .replace(/\d{3,}/g, withoutRuns)
    .replace(/[013457@$!]/g, (c) => LOOKALIKES[c]);

  return (
    /^(.{1,11}?)\1+$/u.test(text) ||
    /^[\p{N}\p{P}+]+$/u.test(text) ||
    new Set(text).size <= 4 ||
    Math.min(unguessable(text, words), unguessable(plain, words)) < 6
  );
}
