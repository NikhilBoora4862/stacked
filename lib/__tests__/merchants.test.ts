import { describe, expect, it } from "vitest";
import {
  bnplCharge,
  cleanDescription,
  feeKind,
  merchantKey,
  normalizeMerchant,
  sameMerchant,
  titleCase,
} from "@/lib/merchants";

const name = (d: string) => normalizeMerchant(d).name;

describe("cleanDescription", () => {
  it("strips processor and card-use prefixes", () => {
    expect(cleanDescription("SQ *BLUE BOTTLE COFFEE")).toBe("BLUE BOTTLE COFFEE");
    expect(cleanDescription("SQ*BLUE BOTTLE COFFEE")).toBe("BLUE BOTTLE COFFEE");
    expect(cleanDescription("TST* JOE'S PIZZA")).toBe("JOE'S PIZZA");
    expect(cleanDescription("PAYPAL *STEAMGAMES")).toBe("STEAMGAMES");
    expect(cleanDescription("POS CORNER BAKERY")).toBe("CORNER BAKERY");
    expect(cleanDescription("POS DEBIT SQ *CORNER BAKERY")).toBe("CORNER BAKERY");
    expect(cleanDescription("DEBIT CARD PURCHASE CORNER BAKERY")).toBe("CORNER BAKERY");
    expect(cleanDescription("PURCHASE AUTHORIZED ON 11/11 CORNER BAKERY")).toBe("CORNER BAKERY");
  });

  it("strips store numbers, card digits and phone numbers", () => {
    expect(cleanDescription("TRADER JOE S #552")).toBe("TRADER JOE S");
    expect(cleanDescription("STARBUCKS STORE 12345")).toBe("STARBUCKS");
    expect(cleanDescription("CORNER BAKERY 00412")).toBe("CORNER BAKERY");
    expect(cleanDescription("CORNER BAKERY XXXX1234")).toBe("CORNER BAKERY");
    expect(cleanDescription("CORNER BAKERY CARD 1234")).toBe("CORNER BAKERY");
    expect(cleanDescription("CORNER BAKERY ...1234")).toBe("CORNER BAKERY");
    expect(cleanDescription("SPOTIFY USA 877-778-1161")).toBe("SPOTIFY USA");
    expect(cleanDescription("HULU 8778244858")).toBe("HULU");
  });

  it("strips a trailing city and state", () => {
    expect(cleanDescription("CORNER BAKERY OAKLAND CA")).toBe("CORNER BAKERY");
    expect(cleanDescription("TRADER JOE S #552 OAKLAND CA")).toBe("TRADER JOE S");
    expect(cleanDescription("BLUE BOTTLE COFFEE      SAN FRANCISCO CA")).toBe("BLUE BOTTLE COFFEE");
    // A one-word name keeps its word: only the state goes.
    expect(cleanDescription("TARGET CA")).toBe("TARGET");
    expect(cleanDescription("ACME TOOLS WA")).toBe("ACME TOOLS");
  });

  it("leaves a plain name alone", () => {
    expect(cleanDescription("Corner Bakery")).toBe("CORNER BAKERY");
  });
});

describe("normalizeMerchant: the alias table", () => {
  it.each([
    ["NETFLIX.COM", "Netflix"],
    ["NETFLIX.COM 866-579-7172 CA", "Netflix"],
    ["SPOTIFY USA", "Spotify"],
    ["Spotify P1A2B3C4D5", "Spotify"],
    ["APPLE.COM/BILL", "Apple"],
    ["APPLE.COM/BILL 866-712-7753 CA", "Apple"],
    ["GOOGLE *YouTube", "YouTube"],
    ["GOOGLE *YouTubePremium g.co/helppay#", "YouTube"],
    ["GOOGLE *Google One", "Google One"],
    ["GOOGLE *GSUITE_EXAMPLE", "Google"],
    ["AMZN Prime*AB12CD34", "Amazon Prime"],
    ["Amazon Prime*1A2B3", "Amazon Prime"],
    ["AMZN Mktp US*AB12", "Amazon"],
    ["AMAZON.COM*AB12CD AMZN.COM/BILL WA", "Amazon"],
    ["HULU 877-8244858 CA", "Hulu"],
    ["DISNEY PLUS", "Disney+"],
    ["PAYPAL *DISNEYPLUS", "Disney+"],
    ["HBO MAX", "Max"],
    ["SQ *STARBUCKS", "Starbucks"],
    ["WAL-MART #1234", "Walmart"],
    ["OPENAI *CHATGPT SUBSCR", "OpenAI"],
    ["DOORDASH*DASHPASS", "DoorDash"],
    ["UBER *EATS", "Uber Eats"],
    ["UBER *TRIP", "Uber"],
  ])("%s is %s", (description, expected) => {
    expect(name(description)).toBe(expected);
  });

  it("names a Buy Now, Pay Later installment for its provider, not the store", () => {
    expect(name("KLARNA* AMAZON")).toBe("Klarna");
    expect(name("AFTERPAY US INC")).toBe("Afterpay");
    expect(name("PAYPAL *PAYIN4 TARGET")).toBe("PayPal Pay in 4");
  });

  it("writes anything else in title case", () => {
    expect(name("SQ *BLUE BOTTLE COFFEE #12 OAKLAND CA")).toBe("Blue Bottle Coffee");
    expect(name("TST* JOE'S PIZZA")).toBe("Joe's Pizza");
    expect(name("HELLOWORLD.COM")).toBe("Helloworld");
    expect(name("#123")).toBe("Unknown");
  });

  it("gives one merchant one key, however the bank wrote it", () => {
    const keys = ["SQ *BLUE BOTTLE COFFEE #12 OAKLAND CA", "SQ*BLUE BOTTLE COFFEE #48", "BLUE BOTTLE COFFEE      SAN FRANCISCO CA"].map(
      (d) => normalizeMerchant(d).key,
    );
    expect(new Set(keys)).toEqual(new Set(["bluebottlecoffee"]));
  });
});

describe("titleCase", () => {
  it("capitalises words, keeps small words low and apostrophes right", () => {
    expect(titleCase("BLUE BOTTLE COFFEE")).toBe("Blue Bottle Coffee");
    expect(titleCase("BED BATH AND BEYOND")).toBe("Bed Bath and Beyond");
    expect(titleCase("THE CORNER STORE")).toBe("The Corner Store");
    expect(titleCase("TRADER JOE'S")).toBe("Trader Joe's");
    expect(titleCase("COCA-COLA")).toBe("Coca-Cola");
    expect(titleCase("EXAMPLE.COM")).toBe("Example");
  });
});

describe("merchantKey", () => {
  it("is lower-case letters and digits", () => {
    expect(merchantKey("Disney+")).toBe("disneyplus");
    expect(merchantKey("Trader Joe's")).toBe("traderjoes");
    expect(merchantKey("Café 21")).toBe("cafe21");
  });
});

describe("bnplCharge", () => {
  it.each([
    ["AFTERPAY US INC", "afterpay", null],
    ["AFTERPAY *NIKE", "afterpay", "Nike"],
    ["KLARNA* NIKE", "klarna", "Nike"],
    ["KLARNA INC", "klarna", null],
    ["AFFIRM * PAY 4ZB8", "affirm", null],
    ["AFFIRM *BEST BUY", "affirm", "Best Buy"],
    ["SEZZLE INC 6514244744 MN", "sezzle", null],
    ["ZIP.CO *TARGET", "zip", "Target"],
    ["QUADPAY", "zip", null],
    ["PAYPAL *PAYIN4", "paypal", null],
    ["PAYPAL *PAY IN 4 TARGET", "paypal", null],
  ])("%s", (description, provider, store) => {
    expect(bnplCharge(description)).toEqual({ provider, store });
  });

  it("isn't fooled by ordinary PayPal or a zip code", () => {
    expect(bnplCharge("PAYPAL *STEAMGAMES")).toBeNull();
    expect(bnplCharge("NETFLIX.COM")).toBeNull();
    expect(bnplCharge("ZIPCAR TRIP")).toBeNull();
  });
});

describe("feeKind", () => {
  it.each([
    ["OVERDRAFT FEE FOR A TRANSACTION", "overdraft"],
    ["LATE FEE", "late"],
    ["LATE PAYMENT FEE", "late"],
    ["INTEREST CHARGE ON PURCHASES", "interest"],
    ["PURCHASE INTEREST CHARGE", "interest"],
    ["FOREIGN TRANSACTION FEE", "foreign"],
    ["INTL TRANSACTION FEE", "foreign"],
  ])("%s is %s", (d, kind) => {
    expect(feeKind(d)).toBe(kind);
  });

  it("isn't a fee otherwise", () => {
    expect(feeKind("NETFLIX.COM")).toBeNull();
    expect(feeKind("LATE NIGHT TACOS")).toBeNull();
  });
});

describe("sameMerchant", () => {
  it("matches a typed subscription to the statement's name", () => {
    expect(sameMerchant("Netflix", "NETFLIX.COM")).toBe(true);
    expect(sameMerchant("Netflix Premium", "Netflix")).toBe(true);
    expect(sameMerchant("Spotfy", "Spotify")).toBe(true);
    expect(sameMerchant("Disney Plus", "Disney+")).toBe(true);
    expect(sameMerchant("YouTube Premium", "GOOGLE *YouTube")).toBe(true);
  });

  it("doesn't match different merchants", () => {
    expect(sameMerchant("Netflix", "Hulu")).toBe(false);
    expect(sameMerchant("Max", "Spotify")).toBe(false);
    expect(sameMerchant("Apple", "Applebee's")).toBe(false);
  });
});
