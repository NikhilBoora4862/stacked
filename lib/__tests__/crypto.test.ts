import { readFileSync } from "node:fs";
import { createDecipheriv, createHmac, hkdfSync, pbkdf2Sync } from "node:crypto";
import "fake-indexeddb/auto";
import Dexie from "dexie";
import { beforeAll, describe, expect, it } from "vitest";
import {
  canEncrypt,
  changePassphrase,
  createKeys,
  type DataKey,
  openRecord,
  PBKDF2_ITERATIONS,
  readKeys,
  type RecordLabel,
  recordId,
  recoveryKeyError,
  replaceRecoveryKey,
  type SealedRecord,
  sealRecord,
  type SyncKeys,
  unlock,
} from "@/lib/crypto";
import { buildDemoData } from "@/lib/demo";
import { newPassphraseError } from "@/lib/passphrase";
import { isStrong } from "@/lib/strength";

const USER = "7f3f7a52-6c0b-4c7e-9a45-0d3f5a1b2c3d";
const OTHER_USER = "11111111-2222-4333-8444-555555555555";
const PASSPHRASE = "orbit lantern pickle granite";

/** Shared: the slow part is slow on purpose. */
let made: { keys: SyncKeys; dataKey: DataKey; recoveryKey: string };
beforeAll(async () => {
  made = await createKeys(USER, PASSPHRASE);
});

const bytes = (base64: string) => Buffer.from(base64, "base64");

/** The same text with one bit of its bytes changed. */
function flip(base64: string, at: number): string {
  const b = bytes(base64);
  b[at] ^= 1;
  return b.toString("base64");
}

const label = (over: Partial<RecordLabel> = {}): RecordLabel => ({
  userId: USER,
  type: "plan",
  id: "0b8f2b9e-0000-4000-8000-000000000001",
  updatedAt: 1_798_000_000_000,
  deleted: false,
  ...over,
});

const PLAN = {
  id: "plan-1",
  provider: "klarna",
  merchant: "Zürich Café & Sons 🧾",
  purchaseCents: 12_345,
  notes: 'Quotes " and \\ and \n a new line',
};

describe("the data key", () => {
  it("is available here", () => {
    expect(canEncrypt()).toBe(true);
  });

  it("is wrapped with at least 600,000 rounds and a random salt", async () => {
    const { keys } = made;
    expect(PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(600_000);
    expect(keys.passphrase.iterations).toBe(PBKDF2_ITERATIONS);
    expect(bytes(keys.passphrase.salt)).toHaveLength(16);
    expect(bytes(keys.passphrase.iv)).toHaveLength(12);
    // 32 bytes of key and 16 of tag, and nothing else.
    expect(bytes(keys.passphrase.key)).toHaveLength(48);
    expect(bytes(keys.recovery.key)).toHaveLength(48);
  });

  it("is new every time, even for the same person and passphrase", async () => {
    const again = await createKeys(USER, PASSPHRASE);
    const parts = (k: SyncKeys) => [k.keyId, ...Object.values(k.passphrase), ...Object.values(k.recovery)];
    const a = parts(made.keys).filter((v) => typeof v === "string");
    const b = parts(again.keys).filter((v) => typeof v === "string");
    expect(new Set([...a, ...b]).size).toBe(a.length + b.length);
    expect(again.recoveryKey).not.toBe(made.recoveryKey);
    // Truly a different key: neither opens the other's records.
    const sealed = await sealRecord(made.dataKey, label(), PLAN);
    expect(await openRecord(again.dataKey, label(), sealed)).toBeUndefined();
  });

  it("can't be read back out of the browser", async () => {
    for (const key of [made.dataKey.records, made.dataKey.ids]) {
      expect(key.extractable).toBe(false);
      await expect(crypto.subtle.exportKey("raw", key)).rejects.toThrow();
      await expect(crypto.subtle.exportKey("jwk", key)).rejects.toThrow();
    }
  });

  it("can be remembered in IndexedDB, still unreadable, and still works", async () => {
    const db = new Dexie("crypto-test");
    db.version(1).stores({ keys: "id" });
    const sealed = await sealRecord(made.dataKey, label(), PLAN);
    await db.table("keys").put({ id: "k", dataKey: made.dataKey });
    const { dataKey } = await db.table("keys").get("k");
    expect(dataKey.records.extractable).toBe(false);
    expect(dataKey.ids.extractable).toBe(false);
    expect(await openRecord(dataKey, label(), sealed)).toEqual(PLAN);
    db.close();
  });
});

describe("unlocking with the passphrase", () => {
  it("gives the same data key on another device", async () => {
    const sealed = await sealRecord(made.dataKey, label(), PLAN);
    // As it would arrive: through JSON.
    const keys = readKeys(JSON.parse(JSON.stringify(made.keys)))!;
    const there = await unlock(USER, keys, { passphrase: ` ${PASSPHRASE} ` });
    expect(await openRecord(there!, label(), sealed)).toEqual(PLAN);
    expect(await recordId(there!, "plan", "plan-1")).toBe(await recordId(made.dataKey, "plan", "plan-1"));
  });

  it("refuses a wrong one cleanly", async () => {
    for (const wrong of ["orbit lantern pickle granit", "Orbit lantern pickle granite", "", "x"]) {
      expect(await unlock(USER, made.keys, { passphrase: wrong }), wrong).toBeNull();
    }
  });

  it("still opens with a weak one, chosen before those were refused", async () => {
    const weak = "Password1234";
    expect(newPassphraseError(weak, "", isStrong)).toBeDefined();
    const old = await createKeys(USER, weak);
    const sealed = await sealRecord(old.dataKey, label(), PLAN);
    const there = await unlock(USER, old.keys, { passphrase: weak });
    expect(await openRecord(there!, label(), sealed)).toEqual(PLAN);
    // And it's enough to change to a better one.
    const keys = await changePassphrase(USER, old.keys, { passphrase: weak }, PASSPHRASE);
    expect(await unlock(USER, keys!, { passphrase: weak })).toBeNull();
    expect(await unlock(USER, keys!, { passphrase: PASSPHRASE })).not.toBeNull();
  });

  it("refuses the right one against someone else's keys", async () => {
    expect(await unlock(OTHER_USER, made.keys, { passphrase: PASSPHRASE })).toBeNull();
  });

  it("refuses keys that were changed by a single bit", async () => {
    const { passphrase } = made.keys;
    const changed: SyncKeys["passphrase"][] = [
      { ...passphrase, salt: flip(passphrase.salt, 0) },
      { ...passphrase, iv: flip(passphrase.iv, 5) },
      { ...passphrase, key: flip(passphrase.key, 0) },
      { ...passphrase, key: flip(passphrase.key, 47) },
      { ...passphrase, iterations: passphrase.iterations + 1 },
    ];
    const results = await Promise.all(
      changed.map((p) => unlock(USER, { ...made.keys, passphrase: p }, { passphrase: PASSPHRASE })),
    );
    expect(results).toEqual(changed.map(() => null));
    const renamed = { ...made.keys, keyId: "another" };
    expect(await unlock(USER, renamed, { passphrase: PASSPHRASE })).toBeNull();
  });
});

describe("unlocking with the recovery key", () => {
  it("is 160 random bits, in groups that are easy to copy", () => {
    expect(made.recoveryKey).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
  });

  it("gives the same data key", async () => {
    const sealed = await sealRecord(made.dataKey, label(), PLAN);
    const there = await unlock(USER, made.keys, { recoveryKey: made.recoveryKey });
    expect(await openRecord(there!, label(), sealed)).toEqual(PLAN);
  });

  it("reads it however it's typed", async () => {
    const plain = made.recoveryKey.replaceAll("-", "");
    for (const typed of [
      plain,
      plain.toLowerCase(),
      made.recoveryKey.replaceAll("-", " "),
      made.recoveryKey.replaceAll("-", "–"),
      `  ${made.recoveryKey}\n`,
      made.recoveryKey.replaceAll("0", "O").replaceAll("1", "l"),
      made.recoveryKey.replaceAll("0", "o").replaceAll("1", "I"),
    ]) {
      expect(recoveryKeyError(typed), typed).toBeUndefined();
      expect(await unlock(USER, made.keys, { recoveryKey: typed }), typed).not.toBeNull();
    }
  });

  it("round trips any bytes, not just these", async () => {
    // Every group of five bits, at every position.
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const { recoveryKey, keys } = (await replaceRecoveryKey(USER, made.keys, {
        recoveryKey: made.recoveryKey,
      }))!;
      for (const c of recoveryKey.replaceAll("-", "")) seen.add(c);
      expect(await unlock(USER, keys, { recoveryKey })).not.toBeNull();
    }
    expect([...seen].sort().join("")).toBe("0123456789ABCDEFGHJKMNPQRSTVWXYZ");
  });

  it("refuses a wrong or incomplete one cleanly", async () => {
    const last = made.recoveryKey.at(-1) === "A" ? "B" : "A";
    const oneOff = made.recoveryKey.slice(0, -1) + last;
    expect(recoveryKeyError(oneOff)).toBeUndefined();
    expect(await unlock(USER, made.keys, { recoveryKey: oneOff })).toBeNull();
    for (const bad of ["", "ABCD", made.recoveryKey.slice(0, -1), `${made.recoveryKey}A`, "U".repeat(32)]) {
      expect(recoveryKeyError(bad), bad).toBeTruthy();
      expect(await unlock(USER, made.keys, { recoveryKey: bad }), bad).toBeNull();
    }
    expect(recoveryKeyError(" ")).toBe("Enter your recovery key.");
  });

  it("doesn't unlock the passphrase's copy, or the other way round", async () => {
    const swapped: SyncKeys = {
      ...made.keys,
      passphrase: { ...made.keys.recovery, iterations: PBKDF2_ITERATIONS },
      recovery: made.keys.passphrase,
    };
    expect(await unlock(USER, swapped, { passphrase: PASSPHRASE })).toBeNull();
    expect(await unlock(USER, swapped, { recoveryKey: made.recoveryKey })).toBeNull();
  });
});

describe("changing the passphrase", () => {
  const NEXT = "velvet compass hums nightly";

  it("keeps the data key and the recovery key, and retires the old passphrase", async () => {
    const sealed = await sealRecord(made.dataKey, label(), PLAN);
    const keys = (await changePassphrase(USER, made.keys, { passphrase: PASSPHRASE }, NEXT))!;
    expect(keys.keyId).toBe(made.keys.keyId);
    expect(keys.recovery).toEqual(made.keys.recovery);
    expect(keys.passphrase.salt).not.toBe(made.keys.passphrase.salt);
    expect(await unlock(USER, keys, { passphrase: PASSPHRASE })).toBeNull();
    for (const secret of [{ passphrase: NEXT }, { recoveryKey: made.recoveryKey }]) {
      const there = await unlock(USER, keys, secret);
      expect(await openRecord(there!, label(), sealed)).toEqual(PLAN);
    }
  });

  it("works from the recovery key, for a forgotten passphrase", async () => {
    const keys = await changePassphrase(USER, made.keys, { recoveryKey: made.recoveryKey }, NEXT);
    expect(await unlock(USER, keys!, { passphrase: NEXT })).not.toBeNull();
  });

  it("does nothing without the current passphrase or recovery key", async () => {
    expect(await changePassphrase(USER, made.keys, { passphrase: "wrong wrong wrong" }, NEXT)).toBeNull();
    expect(await changePassphrase(USER, made.keys, { recoveryKey: "nope" }, NEXT)).toBeNull();
  });
});

describe("a new recovery key", () => {
  it("replaces the old one and leaves the passphrase alone", async () => {
    const next = (await replaceRecoveryKey(USER, made.keys, { passphrase: PASSPHRASE }))!;
    expect(next.recoveryKey).not.toBe(made.recoveryKey);
    expect(next.keys.passphrase).toEqual(made.keys.passphrase);
    expect(await unlock(USER, next.keys, { recoveryKey: made.recoveryKey })).toBeNull();
    const sealed = await sealRecord(made.dataKey, label(), PLAN);
    const there = await unlock(USER, next.keys, { recoveryKey: next.recoveryKey });
    expect(await openRecord(there!, label(), sealed)).toEqual(PLAN);
  });

  it("needs the current passphrase or recovery key", async () => {
    expect(await replaceRecoveryKey(USER, made.keys, { passphrase: "wrong wrong wrong" })).toBeNull();
  });
});

describe("keys as a server returns them", () => {
  const change = (over: object) => readKeys({ ...made.keys, ...over });

  it("accepts its own, and drops anything extra", () => {
    const extra = {
      ...made.keys,
      note: "x",
      passphrase: { ...made.keys.passphrase, hint: "x" },
    };
    expect(readKeys(extra)).toEqual(made.keys);
  });

  it("won't use fewer rounds, or enough to freeze the device", () => {
    for (const iterations of [0, 1, 1000, 599_999, 600_000.5, 2 ** 31, NaN, "600000", null]) {
      expect(change({ passphrase: { ...made.keys.passphrase, iterations } }), String(iterations)).toBeNull();
    }
    expect(change({ passphrase: { ...made.keys.passphrase, iterations: 1_000_000 } })).not.toBeNull();
  });

  it("refuses the wrong sizes, shapes and versions", () => {
    const { passphrase, recovery } = made.keys;
    expect(change({ version: 2 })).toBeNull();
    expect(change({ keyId: "" })).toBeNull();
    expect(change({ keyId: 7 })).toBeNull();
    expect(change({ recovery: null })).toBeNull();
    expect(change({ passphrase: undefined })).toBeNull();
    expect(change({ passphrase: { ...passphrase, salt: "" } })).toBeNull();
    expect(change({ passphrase: { ...passphrase, iv: recovery.salt } })).toBeNull();
    expect(change({ recovery: { ...recovery, key: `${recovery.key}AAAA` } })).toBeNull();
    expect(change({ recovery: { ...recovery, key: "not base64!" } })).toBeNull();
    for (const nothing of [null, undefined, [], "", 1]) expect(readKeys(nothing)).toBeNull();
  });
});

describe("a record's id on the server", () => {
  it("is the same every time and says nothing", async () => {
    const id = await recordId(made.dataKey, "payment", "plan-1#3");
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(await recordId(made.dataKey, "payment", "plan-1#3")).toBe(id);
    expect(id).not.toContain("plan");
  });

  it("differs by record, type and account", async () => {
    const other = await createKeys(OTHER_USER, PASSPHRASE);
    const ids = await Promise.all([
      recordId(made.dataKey, "plan", "a"),
      recordId(made.dataKey, "plan", "b"),
      recordId(made.dataKey, "bill", "a"),
      recordId(made.dataKey, "bill a", ""),
      recordId(other.dataKey, "plan", "a"),
    ]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("records", () => {
  it("come back exactly as they went in", async () => {
    const history = Array.from({ length: 500 }, (_, i) => ({ date: "2026-01-01", priceCents: i + 1 }));
    for (const value of [PLAN, {}, { nested: [1, { a: null }], zero: 0, no: false }, { history }, null]) {
      const sealed = await sealRecord(made.dataKey, label(), value);
      expect(await openRecord(made.dataKey, label(), sealed)).toEqual(value);
    }
  });

  it("use a fresh random IV every time", async () => {
    const sealed = await Promise.all(
      Array.from({ length: 1000 }, () => sealRecord(made.dataKey, label(), PLAN)),
    );
    expect(new Set(sealed.map((s) => s.iv)).size).toBe(1000);
    expect(new Set(sealed.map((s) => s.data)).size).toBe(1000);
    expect(bytes(sealed[0].iv)).toHaveLength(12);
  });

  it("are refused if they were moved, aged, or turned into a delete", async () => {
    const sealed = await sealRecord(made.dataKey, label(), PLAN);
    const moved: Partial<RecordLabel>[] = [
      { userId: OTHER_USER },
      { type: "bill" },
      { id: "0b8f2b9e-0000-4000-8000-000000000002" },
      { updatedAt: 1_798_000_000_001 },
      { deleted: true },
    ];
    for (const over of moved) {
      expect(await openRecord(made.dataKey, label(over), sealed), JSON.stringify(over)).toBeUndefined();
    }
    expect(await openRecord(made.dataKey, label(), sealed)).toEqual(PLAN);
  });

  it("can't be swapped with each other", async () => {
    const a = label({ id: "0b8f2b9e-0000-4000-8000-00000000000a" });
    const b = label({ id: "0b8f2b9e-0000-4000-8000-00000000000b" });
    const sealedA = await sealRecord(made.dataKey, a, { cents: 1 });
    const sealedB = await sealRecord(made.dataKey, b, { cents: 2 });
    expect(await openRecord(made.dataKey, a, sealedB)).toBeUndefined();
    expect(await openRecord(made.dataKey, b, sealedA)).toBeUndefined();
    // Nor can one's IV go with another's contents.
    expect(await openRecord(made.dataKey, a, { ...sealedA, iv: sealedB.iv })).toBeUndefined();
  });

  it("are refused if any byte was changed", async () => {
    const sealed = await sealRecord(made.dataKey, label(), PLAN);
    const size = bytes(sealed.data).length;
    const changed: SealedRecord[] = [
      ...Array.from({ length: size }, (_, i) => ({ ...sealed, data: flip(sealed.data, i) })),
      ...Array.from({ length: 12 }, (_, i) => ({ ...sealed, iv: flip(sealed.iv, i) })),
      { ...sealed, data: bytes(sealed.data).subarray(0, -1).toString("base64") },
      { ...sealed, data: "" },
      { ...sealed, data: "not base64!" },
      { ...sealed, iv: "" },
      { ...sealed, iv: "not base64!" },
    ];
    const opened = await Promise.all(changed.map((s) => openRecord(made.dataKey, label(), s)));
    expect(opened.every((o) => o === undefined)).toBe(true);
  });

  it("don't give away their length", async () => {
    const size = async (value: object | null) =>
      bytes((await sealRecord(made.dataKey, label(), value)).data).length;
    const short = await size({ merchant: "Nike" });
    expect(await size({ merchant: "A much longer shop name than that one", notes: "x".repeat(100) })).toBe(short);
    expect(await size(null)).toBe(short);
    expect((short - 16) % 256).toBe(0);
  });
});

describe("anything sent", () => {
  it("holds no name, amount, date, id, note, passphrase or key", async () => {
    const demo = buildDemoData("2026-12-24");
    const records: [type: string, id: string, value: object][] = [
      ...demo.plans.map((p): [string, string, object] => ["plan", p.id, { ...p, notes: "Birthday gift for Maya" }]),
      ...demo.paymentStatuses.map((s): [string, string, object] => ["payment", `${s.planId}#${s.index}`, s]),
      ...(demo.subscriptions ?? []).map((s): [string, string, object] => ["subscription", s.id, s]),
      ["pay", "default", { frequency: "biweekly", nextPayDate: "2027-01-08", netPayCents: 164_250 }],
    ];
    expect(records.length).toBeGreaterThan(10);

    const sent: unknown[] = [made.keys];
    for (const [type, localId, value] of records) {
      const l = label({ type, id: await recordId(made.dataKey, type, localId) });
      sent.push({ ...l, ...(await sealRecord(made.dataKey, l, value)) });
    }

    // Every text and number inside every record, as long as it could be
    // recognised (a lone "4" turns up in any id).
    const secrets = new Set<string>([PASSPHRASE, made.recoveryKey, made.recoveryKey.replaceAll("-", "")]);
    const collect = (v: unknown): void => {
      if (typeof v === "string" && v.length >= 4) secrets.add(v);
      else if (typeof v === "number" && v >= 1000) secrets.add(String(v));
      else if (v && typeof v === "object") Object.values(v).forEach(collect);
    };
    for (const [, localId, value] of records) collect([localId, value]);
    for (const field of ["merchant", "purchaseCents", "netPayCents", "notes", "priceCents"]) secrets.add(field);
    // The record types are sent as they are, by design.
    for (const type of new Set(records.map((r) => r[0]))) secrets.delete(type);
    expect(secrets.size).toBeGreaterThan(40);

    // As text, and as the bytes behind every base64 string.
    const strings: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === "string") strings.push(v, bytes(v).toString("latin1"));
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(sent);
    const haystack = `${JSON.stringify(sent)}\n${strings.join("\n")}`;
    for (const secret of secrets) expect(haystack.includes(secret), secret).toBe(false);
  });

  it("is never logged or stored by the encryption itself", () => {
    const source = ["lib/crypto.ts", "lib/passphrase.ts"].map((f) => readFileSync(f, "utf8")).join("\n");
    expect(source).not.toMatch(/console\.|fetch\(|localStorage|sessionStorage|indexedDB|Math\.random/);
    // No key that could be read back out.
    expect(source).not.toMatch(/exportKey|wrapKey|,\s*true,\s*\[/);
  });
});

/*
 * Made once with version 1 of the format, on a made-up account. It has to
 * open forever: if this fails, a change to lib/crypto.ts would lock people
 * out of what they've already synced. Add a new version; don't edit this.
 */
describe("data synced by an earlier version", () => {
  const saved = JSON.parse(readFileSync("lib/__tests__/fixtures/sync-format-v1.json", "utf8"));

  it("still opens, with the passphrase or the recovery key", async () => {
    const keys = readKeys(saved.keys)!;
    for (const secret of [{ passphrase: saved.passphrase }, { recoveryKey: saved.recoveryKey }]) {
      const dataKey = (await unlock(saved.userId, keys, secret))!;
      expect(await openRecord(dataKey, saved.label, saved.sealed)).toEqual(saved.value);
      expect(await recordId(dataKey, "plan", saved.value.id)).toBe(saved.label.id);
    }
  });
});

/*
 * The same bytes, worked out again with Node's own crypto instead of ours.
 * If these pass, the format is what the comments say it is.
 */
describe("checked against another implementation", () => {
  const bind = (...parts: unknown[]) => Buffer.from(JSON.stringify(["stacked", 1, ...parts]));

  function gcmOpen(key: Buffer, iv: string, data: string, bound: Buffer): Buffer {
    const all = bytes(data);
    const d = createDecipheriv("aes-256-gcm", key, bytes(iv));
    d.setAAD(bound);
    d.setAuthTag(all.subarray(-16));
    return Buffer.concat([d.update(all.subarray(0, -16)), d.final()]);
  }
  const hkdf = (secret: Buffer, salt: Buffer, use: string) =>
    Buffer.from(hkdfSync("sha256", secret, salt, bind(use), 32));

  function rawKey(): Buffer {
    const { passphrase, keyId } = made.keys;
    const wrapper = pbkdf2Sync(PASSPHRASE, bytes(passphrase.salt), 600_000, 32, "sha256");
    return gcmOpen(wrapper, passphrase.iv, passphrase.key, bind("key", "passphrase", USER, keyId));
  }

  it("the passphrase really is PBKDF2-SHA256 at 600,000 rounds over a 256-bit key", () => {
    expect(rawKey()).toHaveLength(32);
  });

  it("the recovery key wraps the very same key", () => {
    const { recovery, keyId } = made.keys;
    const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    const bits = [...made.recoveryKey.replaceAll("-", "")]
      .map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0"))
      .join("");
    const secret = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
    expect(secret).toHaveLength(20);
    const wrapper = hkdf(secret, bytes(recovery.salt), "recovery");
    const raw = gcmOpen(wrapper, recovery.iv, recovery.key, bind("key", "recovery", USER, keyId));
    expect(raw.equals(rawKey())).toBe(true);
  });

  it("records are AES-256-GCM, bound to their label, and ids are HMAC-SHA256", async () => {
    const l = label();
    const sealed = await sealRecord(made.dataKey, l, PLAN);
    const none = Buffer.alloc(0);
    const text = gcmOpen(
      hkdf(rawKey(), none, "records"),
      sealed.iv,
      sealed.data,
      bind("record", l.userId, l.type, l.id, l.updatedAt, l.deleted),
    ).toString("utf8");
    expect(JSON.parse(text)).toEqual(PLAN);
    // Padded with spaces to a multiple of 256 bytes.
    expect(Buffer.byteLength(text) % 256).toBe(0);

    const mac = createHmac("sha256", hkdf(rawKey(), none, "ids")).update(bind("id", "plan", "plan-1"));
    const id = await recordId(made.dataKey, "plan", "plan-1");
    expect(id.replaceAll("-", "")).toBe(mac.digest("hex").slice(0, 32));
  });
});
