import type { Provider } from "./types";

/*
 * Turning a statement's description ("SQ *BLUE BOTTLE COFFEE #1234 OAKLAND
 * CA") into a merchant name a person would write ("Blue Bottle Coffee"),
 * and a key that stays the same from one charge to the next, so charges
 * from one merchant can be grouped. Pure.
 *
 * In order: card-network and processor prefixes go ("SQ *", "TST*",
 * "PAYPAL *", "POS", "DEBIT CARD PURCHASE"...), then card digits, phone
 * numbers, store numbers and dates, then a trailing city and state. Then
 * the alias table names the merchants people know ("NETFLIX.COM" is
 * Netflix), and anything else is written in title case.
 */

// ---------------------------------------------------------------------------
// Aliases
// ---------------------------------------------------------------------------

/**
 * Well-known merchants, tested in order against the description in capitals
 * (prefixes already gone), so a specific name comes before a general one:
 * YouTube before Google, Amazon Prime before Amazon.
 */
export const MERCHANT_ALIASES: readonly (readonly [RegExp, string])[] = [
  [/\bNETFLIX/, "Netflix"],
  [/\bSPOTIFY/, "Spotify"],
  [/\bHULU/, "Hulu"],
  [/DISNEY ?(PLUS|\+)|DISNEYPLUS/, "Disney+"],
  [/\bHBO ?MAX|\bMAX\.COM/, "Max"],
  [/PARAMOUNT ?(PLUS|\+)|PARAMOUNTPLUS/, "Paramount+"],
  [/\bPEACOCK/, "Peacock"],
  [/\bYOUTUBE|GOOGLE \*?YOUTUBE|GOOGLE\*YOUTUBE/, "YouTube"],
  [/GOOGLE ?\*?(STORAGE|ONE)|GOOGLE ONE/, "Google One"],
  [/\bGOOGLE\b/, "Google"],
  [/APPLE\.COM ?\/? ?BILL|\bITUNES|\bAPPLE ?COM ?BILL|^APPLE SERVICES$/, "Apple"],
  [/\bAMZN ?PRIME|\bAMAZON ?PRIME|\bPRIME ?VIDEO|\bPRIME MEMBERSHIP/, "Amazon Prime"],
  [/\bAUDIBLE/, "Audible"],
  [/\bKINDLE/, "Kindle"],
  [/\bAMZN|\bAMAZON/, "Amazon"],
  [/\bADOBE/, "Adobe"],
  [/\bMICROSOFT|\bMSFT\b/, "Microsoft"],
  [/\bXBOX/, "Xbox"],
  [/PLAYSTATION|SONY ?NETWORK/, "PlayStation"],
  [/\bNINTENDO/, "Nintendo"],
  [/\bSTEAM ?(GAMES|PURCHASE|POWERED)|STEAMGAMES/, "Steam"],
  [/\bDROPBOX/, "Dropbox"],
  [/\bOPENAI|CHATGPT/, "OpenAI"],
  [/\bANTHROPIC|CLAUDE\.AI/, "Anthropic"],
  [/\bGITHUB/, "GitHub"],
  [/\bNOTION/, "Notion"],
  [/\bCANVA/, "Canva"],
  [/\bDUOLINGO/, "Duolingo"],
  [/\bCRUNCHYROLL/, "Crunchyroll"],
  [/\bTWITCH/, "Twitch"],
  [/\bPATREON/, "Patreon"],
  [/\bSIRIUS ?XM/, "SiriusXM"],
  [/\bNYTIMES|NEW YORK TIMES|\bNYT\b/, "New York Times"],
  [/\bWSJ\b|WALL STREET JOURNAL/, "Wall Street Journal"],
  [/\bPELOTON/, "Peloton"],
  [/PLANET ?FITNESS|\bPF ?CLUB/, "Planet Fitness"],
  [/\bDASHPASS|\bDOORDASH/, "DoorDash"],
  [/UBER ?\*? ?EATS/, "Uber Eats"],
  [/\bUBER\b/, "Uber"],
  [/\bLYFT/, "Lyft"],
  [/\bINSTACART/, "Instacart"],
  [/\bGRUBHUB/, "Grubhub"],
  [/\bHELLO ?FRESH/, "HelloFresh"],
  [/\bSTARBUCKS/, "Starbucks"],
  [/WAL-?MART|\bWM SUPERCENTER|WALMART/, "Walmart"],
  [/\bTARGET\b/, "Target"],
  [/\bCOSTCO/, "Costco"],
  [/TRADER JOE/, "Trader Joe's"],
  [/WHOLE ?FOODS|\bWHOLEFDS|\bWFM\b/, "Whole Foods"],
  [/\bCHEVRON/, "Chevron"],
  [/\bSHELL OIL|\bSHELL SERVICE/, "Shell"],
  [/\bLINKEDIN/, "LinkedIn"],
  [/\bTINDER/, "Tinder"],
  [/\bBUMBLE/, "Bumble"],
  [/\bHINGE/, "Hinge"],
  [/\bVERIZON/, "Verizon"],
  [/\bAT ?& ?T\b|\bATT\*/, "AT&T"],
  [/T-?MOBILE/, "T-Mobile"],
  [/\bXFINITY|\bCOMCAST/, "Xfinity"],
  [/\bCHIPOTLE/, "Chipotle"],
  [/\bMCDONALD/, "McDonald's"],
];

// ---------------------------------------------------------------------------
// Buy Now, Pay Later
// ---------------------------------------------------------------------------

export type BnplProvider = Exclude<Provider, "other">;

const BNPL_PATTERNS: readonly (readonly [RegExp, BnplProvider])[] = [
  // PayPal Pay in 4 before plain PayPal (which is not a plan).
  [/PAYPAL ?\*? ?(PAY ?IN ?4|PAYIN4|PI4)\b|PAY ?IN ?4/, "paypal"],
  [/\bAFTERPAY/, "afterpay"],
  [/\bKLARNA/, "klarna"],
  [/\bAFFIRM/, "affirm"],
  [/\bSEZZLE/, "sezzle"],
  [/\bZIP\.?CO\b|\bZIP ?PAY|\bQUADPAY|^ZIP\b/, "zip"],
];

export interface BnplCharge {
  provider: BnplProvider;
  /** The store after the provider, when the description names one ("AFTERPAY *NIKE"). */
  store: string | null;
}

/** Whether a description is a Buy Now, Pay Later installment, and whose. */
export function bnplCharge(description: string): BnplCharge | null {
  const upper = squash(description.toUpperCase());
  for (const [re, provider] of BNPL_PATTERNS) {
    if (!re.test(upper)) continue;
    // "KLARNA* NIKE", "AFTERPAY *NIKE US", "AFFIRM * PAY 4ZB8": the text
    // after the star, if it's a name and not a reference.
    const star = upper.indexOf("*");
    let store: string | null = null;
    if (star !== -1) {
      const after = cleanDescription(upper.slice(star + 1));
      if (
        after &&
        !/^(PAY ?IN ?4|PAYIN4|PAY\b|INC\b|US\b|PI4\b)/.test(after) &&
        !BNPL_PATTERNS.some(([p]) => p.test(after))
      ) {
        store = titleCase(after);
      }
    }
    return { provider, store };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Fees
// ---------------------------------------------------------------------------

export type FeeKind = "overdraft" | "late" | "interest" | "foreign";

const FEE_PATTERNS: readonly (readonly [RegExp, FeeKind])[] = [
  [/OVERDRAFT|\bOD FEE|INSUFFICIENT FUNDS|\bNSF\b/, "overdraft"],
  [/LATE (PAYMENT )?FEE|LATE CHARGE/, "late"],
  [/INTEREST CHARGE|INTEREST CHARGED|PURCHASE INTEREST|FINANCE CHARGE|^INTEREST\b/, "interest"],
  [/FOREIGN (TRANSACTION|TRANS|TXN|EXCHANGE)|INTL? (TRANSACTION|TRANS|TXN) FEE|INTERNATIONAL TRANSACTION FEE|FOREIGN FEE/, "foreign"],
];

export const FEE_LABELS: Record<FeeKind, string> = {
  overdraft: "Overdraft fee",
  late: "Late fee",
  interest: "Interest charge",
  foreign: "Foreign transaction fee",
};

export function feeKind(description: string): FeeKind | null {
  const upper = squash(description.toUpperCase());
  for (const [re, kind] of FEE_PATTERNS) if (re.test(upper)) return kind;
  return null;
}

// ---------------------------------------------------------------------------
// Cleaning
// ---------------------------------------------------------------------------

/** Collapses runs of whitespace (kept as "  " markers where it matters, see below). */
function squash(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/**
 * Prefixes that say how a card was used or who processed it, not who was
 * paid. Each is removed from the start, repeatedly ("POS DEBIT SQ *...").
 */
const PREFIXES: readonly RegExp[] = [
  /^DEBIT CARD PURCHASE\b[ -]*/,
  /^DEBIT CARD\b[ -]*/,
  /^CHECK ?CARD(?: \d{4})?\b[ -]*/,
  /^PURCHASE AUTHORI[ZS]ED ON \d{1,2}\/\d{1,2}\b[ -]*/,
  /^PURCHASE\b[ -]+/,
  /^RECURRING (?:DEBIT )?(?:PURCHASE|PAYMENT)\b[ -]*/,
  /^POS(?: DEBIT| PURCHASE| WITHDRAWAL)?\b[ -]*/,
  /^ACH (?:DEBIT|WITHDRAWAL)\b[ -]*/,
  /^PREAUTHORIZED DEBIT\b[ -]*/,
  /^SQ ?\* ?/,
  /^TST ?\* ?/,
  /^SP ?\* ?/,
  /^PAYPAL ?\* ?/,
  /^PP ?\* ?/,
  /^IN ?\* ?/,
  /^DD ?\* ?(?!DOORDASH)/,
  /^\d{2}\/\d{2}\s+/,
];

const US_STATES = new Set(
  (
    "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ " +
    "NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR"
  ).split(" "),
);

/**
 * A description with the noise taken out, still in capitals:
 * "SQ *BLUE BOTTLE COFFEE #1234   OAKLAND CA" is "BLUE BOTTLE COFFEE".
 */
export function cleanDescription(description: string): string {
  let s = description.toUpperCase().replace(/\t/g, " ").trim();

  // Bank exports pad the name and the place into columns: "NAME   CITY ST".
  // A run of 3 or more spaces is where the name ends.
  const gap = s.search(/ {3,}/);
  if (gap > 2) s = s.slice(0, gap);
  s = squash(s);

  for (let changed = true; changed; ) {
    changed = false;
    for (const re of PREFIXES) {
      const next = s.replace(re, "");
      if (next !== s && next.length > 0) {
        s = next.trim();
        changed = true;
      }
    }
  }

  s = s
    // Card digits: "XXXX1234", "CARD 1234", "...1234", "*1234" at the end.
    .replace(/\b(?:X{2,}|\*{2,})\d{2,}\b/g, " ")
    .replace(/\bCARD(?: ?(?:NO|#|ENDING(?: IN)?))? ?\d{4}\b/g, " ")
    .replace(/(?:\.{3}|\*)\d{4}$/, " ")
    // Phone numbers: "866-579-7172", "800.555.0100", "8005550100".
    .replace(/\b(?:1[-. ]?)?\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/g, " ")
    .replace(/\b1?8[0-9]{2}\d{7}\b/g, " ")
    // Dates inside the description: "12/03", "12/03/26".
    .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, " ")
    // Store numbers: "#1234", "STORE 1234", "NO. 12", a lone number of 3+ digits.
    .replace(/#\s?\d+\b/g, " ")
    .replace(/\b(?:STORE|STR|NO\.?|UNIT|LOC)\s?\d+\b/g, " ")
    .replace(/\b[A-Z]?\d{3,}[A-Z]?\b/g, " ")
    .replace(/[#*]+/g, " ");
  s = squash(s);

  // A trailing state: "OAKLAND CA" loses both words when what's left still
  // has a name; "CA" alone after a one-word name ("TARGET CA") just loses CA.
  const words = s.split(" ");
  if (words.length >= 2 && US_STATES.has(words.at(-1)!)) {
    words.pop();
    // The city: one word, kept if it would leave nothing, or when it
    // carries a ".COM" or a digit (part of the name, not a place).
    if (words.length >= 3 && !/[.\d]/.test(words.at(-1)!)) words.pop();
  }
  s = words.join(" ");
  return squash(s.replace(/[\s,.\-]+$/, ""));
}

const SMALL_WORDS = new Set(["a", "an", "and", "at", "by", "for", "in", "of", "on", "or", "the", "to"]);

/**
 * Title case for display: "BLUE BOTTLE COFFEE" is "Blue Bottle Coffee",
 * "TRADER JOE'S" is "Trader Joe's". Short joining words stay lower case
 * except first; a web address loses its ".com".
 */
export function titleCase(s: string): string {
  const words = squash(s.toLowerCase().replace(/\.(com|net|org|co|io)\b/g, "")).split(" ");
  return words
    .filter(Boolean)
    .map((w, i) => {
      if (i > 0 && SMALL_WORDS.has(w)) return w;
      return w.replace(/(^|[-/&(])([a-z])/g, (_, sep: string, c: string) => sep + c.toUpperCase());
    })
    .join(" ");
}

export interface Merchant {
  /** For display: "Netflix", "Blue Bottle Coffee". */
  name: string;
  /** For grouping: lower case letters and digits only, "bluebottlecoffee". */
  key: string;
}

/** The merchant behind a statement description. */
export function normalizeMerchant(description: string): Merchant {
  // A plan installment is the provider's charge, whatever store it names
  // ("KLARNA* AMAZON" is Klarna, not Amazon).
  const bnpl = bnplCharge(description);
  if (bnpl) {
    const name = PROVIDER_NAMES[bnpl.provider];
    return { name, key: merchantKey(name) };
  }
  const upper = squash(description.toUpperCase());
  const cleaned = cleanDescription(description);
  // Aliases look at the raw text too: "GOOGLE *YouTube" loses its
  // "GOOGLE" to nothing, but "PAYPAL *NETFLIX" needs the prefix gone.
  for (const [re, name] of MERCHANT_ALIASES) {
    if (re.test(cleaned) || re.test(upper)) return { name, key: merchantKey(name) };
  }
  // Cleaning can take everything ("#123"): then the raw text, if it has
  // any letters at all.
  const source = /[A-Z]/.test(cleaned) ? cleaned : /[A-Z]/.test(upper) ? upper : "";
  const name = titleCase(source) || "Unknown";
  return { name, key: merchantKey(name) };
}

const PROVIDER_NAMES: Record<BnplProvider, string> = {
  afterpay: "Afterpay",
  klarna: "Klarna",
  affirm: "Affirm",
  paypal: "PayPal Pay in 4",
  sezzle: "Sezzle",
  zip: "Zip",
};

/** "Blue Bottle Coffee" is "bluebottlecoffee". */
export function merchantKey(name: string): string {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\+/g, "plus")
    .replace(/[^a-z0-9]/g, "");
}

// ---------------------------------------------------------------------------
// Fuzzy matching
// ---------------------------------------------------------------------------

/** Levenshtein distance, two rows at a time. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** "Netflix Premium" is ["netflix", "premium"]. */
function tokens(name: string): string[] {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\+/g, " plus")
    .replace(/'/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * Whether two names are the same merchant: a subscription typed as
 * "Netflix Premium" and a statement's "NETFLIX.COM", or "Spotfy" and
 * "Spotify". Both go through the alias table first; then every word of the
 * shorter name is a word of the longer one, or the two are at least 80%
 * alike letter for letter. "Apple" is not "Applebee's".
 */
export function sameMerchant(a: string, b: string): boolean {
  const na = normalizeMerchant(a);
  const nb = normalizeMerchant(b);
  if (!na.key || !nb.key) return false;
  if (na.key === nb.key) return true;
  for (const [x, y] of [
    [tokens(na.name), tokens(nb.name)],
    [tokens(a), tokens(b)],
  ]) {
    const [short, long] = x.length <= y.length ? [x, y] : [y, x];
    if (short.length && short.join("").length >= 3 && short.every((t) => long.includes(t))) return true;
  }
  const longer = Math.max(na.key.length, nb.key.length);
  return 1 - editDistance(na.key, nb.key) / longer >= 0.8;
}
