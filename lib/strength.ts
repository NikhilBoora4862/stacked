import { type MatchExtended, type MatchOptions, ZxcvbnFactory } from "@zxcvbn-ts/core";
// A file inside the package, not something it exports, so its version is pinned.
import WordSequences from "@zxcvbn-ts/core/dist/matcher/wordSequence/matching";
import { adjacencyGraphs, dictionary as common } from "@zxcvbn-ts/language-common";
import { dictionary as english } from "@zxcvbn-ts/language-en";

/*
 * How hard a passphrase is to guess, worked out here on the device by zxcvbn.
 * It knows leaked passwords, everyday words, names, dates and keyboard
 * patterns. Those lists make this about as big as the rest of the app put
 * together, so nothing imports it up front: a form for choosing a passphrase
 * asks for it when it opens (components/sync/use-strength.ts). It sends
 * nothing anywhere.
 */

const listOf = (match: MatchExtended) =>
  "dictionaryName" in match ? match.dictionaryName : undefined;

/**
 * zxcvbn has short lists of things people say in order (numbers, days,
 * colours, planets), and takes any words from any of them for one easy
 * sequence: "one two three", but also "red eight mercury four december".
 * Here a sequence has to stay in one list.
 */
class OneListSequences extends WordSequences {
  match(options: MatchOptions) {
    const matches = options.matches ?? [];
    return [...new Set(matches.map(listOf))].flatMap((list) =>
      super.match({ ...options, matches: matches.filter((match) => listOf(match) === list) }),
    );
  }
}

const zxcvbn = new ZxcvbnFactory(
  { graphs: adjacencyGraphs, dictionary: { ...common, ...english } },
  // It wants all three, but scores a sequence itself, and its written advice isn't used.
  { wordSequence: { Matching: OneListSequences, scoring: () => 1, feedback: () => null } },
);

/** Whether a passphrase gets zxcvbn's top score, 4 out of 4, without help from its punctuation. */
export function isStrong(passphrase: string, email: string): boolean {
  const own = partsOf(email);
  return zxcvbn.check(passphrase, own).score === 4 && wordsAreEnough(passphrase, own);
}

/** The account's email, whole and in pieces. Anyone after the account knows it. */
function partsOf(email: string): string[] {
  const parts = [/@/, /[^\p{L}\p{N}]+/u, /[^\p{L}]+/u].flatMap((between) => email.split(between));
  return [...new Set([email, ...parts])].filter((part) => part.length >= 3);
}

/** How many guesses zxcvbn's top score stands for. */
const TOP_SCORE = 1e10;

/** As much as zxcvbn reads of a very long one. */
const LONGEST = 256;

/** Anything that isn't a letter, a digit or an emoji. */
const BETWEEN = /[^\p{L}\p{M}\p{N}\p{Extended_Pictographic}]/gu;

/**
 * zxcvbn counts each space and symbol as one more thing to guess, so
 * "elephant giraffe!" gets its top score too. People put those in the same
 * few places, so the words have to be worth that many guesses without them,
 * each one counted once.
 *
 * When half of it or more is neither a word nor a pattern, as in
 * "x7Kq!vR2mZp9", the symbols are as random as the rest, and that's enough.
 */
function wordsAreEnough(passphrase: string, own: string[]): boolean {
  const text = passphrase.slice(0, LONGEST).toLowerCase();
  let guesses = 1;
  let length = 0;
  // One or two kinds of symbol are decoration, as in "Password-123!". More aren't.
  let random = Math.max(0, new Set(text.match(BETWEEN)).size - 2);
  [...new Set(text.split(BETWEEN))].filter(Boolean).forEach((word, i) => {
    const size = [...word].length;
    const found = zxcvbn.check(word, own);
    // zxcvbn's own sum: every part's guesses, times the orders they can be in,
    // and never fewer than this for a part.
    guesses *= (i + 1) * Math.max(found.guesses, size > 1 ? 50 : 10);
    length += size;
    for (const part of found.sequence) {
      if (part.pattern === "bruteforce") random += [...part.token].length;
    }
  });
  return guesses >= TOP_SCORE || random * 2 >= length;
}
