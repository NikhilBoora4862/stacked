import { normalizePassphrase } from "./passphrase";

/*
 * End-to-end encryption for sync. Pure: keys and bytes in, keys and bytes
 * out. No storage, no network, no logging, and no cipher of its own, only
 * the browser's WebCrypto.
 *
 * One random 256-bit data key is made on the device when sync is set up. It
 * leaves the device only encrypted ("wrapped"), twice over:
 *
 *   by the passphrase     PBKDF2-SHA256, slow on purpose, makes the wrapping key
 *   by the recovery key   160 random bits, shown once; HKDF makes the wrapping key
 *
 * Every record is encrypted with AES-GCM and a fresh random IV. The user,
 * type, id, edit time and "this is a delete" are authenticated with it, so
 * a server can't move a record to another account or id, pass an old copy
 * off as new, or invent a delete.
 *
 * What a server can see of a record: its type, a scrambled id, when it was
 * last edited, whether it was deleted, and its size to the nearest 256 bytes.
 */

export const CRYPTO_VERSION = 1;
/** OWASP's minimum for PBKDF2-SHA256. */
export const PBKDF2_ITERATIONS = 600_000;
/** More than this only locks up the device. */
const MAX_ITERATIONS = 10_000_000;

const KEY_BYTES = 32;
const SALT_BYTES = 16;
const IV_BYTES = 12;
/** AES-GCM adds this to everything it encrypts. */
const TAG_BYTES = 16;
const RECOVERY_BYTES = 20;
/** Records are padded to a multiple of this, so a size says little. */
const PAD_BYTES = 256;

type Bytes = Uint8Array<ArrayBuffer>;

/**
 * The data key as a device keeps it: two keys made from it, which no code
 * can read back out, this included. Safe to store in IndexedDB as it is.
 */
export interface DataKey {
  /** AES-GCM: encrypts and decrypts records. */
  records: CryptoKey;
  /** HMAC-SHA256: turns a record's id into one that says nothing. */
  ids: CryptoKey;
}

/** The data key, encrypted. All base64. */
export interface WrappedKey {
  salt: string;
  iv: string;
  key: string;
}

/** What the server keeps, so another device can unlock the same data. */
export interface SyncKeys {
  version: number;
  /** Random. Names this data key, so a device notices if sync was started over. */
  keyId: string;
  passphrase: WrappedKey & { iterations: number };
  recovery: WrappedKey;
}

/** Either one unlocks the data key. */
export type Secret = { passphrase: string } | { recoveryKey: string };

/** The part of a record the server can read. All of it is authenticated. */
export interface RecordLabel {
  userId: string;
  type: string;
  /** From recordId(), never the id used on the device. */
  id: string;
  /** When it was last edited, in milliseconds. */
  updatedAt: number;
  deleted: boolean;
}

/** An encrypted record. Both base64. */
export interface SealedRecord {
  iv: string;
  data: string;
}

/** False without https (or localhost), where browsers turn WebCrypto off. */
export function canEncrypt(): boolean {
  return typeof crypto !== "undefined" && !!crypto.subtle;
}

// ---------------------------------------------------------------------------
// The data key
// ---------------------------------------------------------------------------

/** A new data key, and the recovery key to show once. Nothing has been sent yet. */
export async function createKeys(
  userId: string,
  passphrase: string,
): Promise<{ keys: SyncKeys; dataKey: DataKey; recoveryKey: string }> {
  const raw = random(KEY_BYTES);
  try {
    const keyId = crypto.randomUUID();
    const [wrapped, recovery, dataKey] = await Promise.all([
      wrapWithPassphrase(raw, userId, keyId, passphrase),
      wrapWithRecovery(raw, userId, keyId),
      dataKeyFrom(raw),
    ]);
    return {
      keys: { version: CRYPTO_VERSION, keyId, passphrase: wrapped, recovery: recovery.wrapped },
      dataKey,
      recoveryKey: recovery.recoveryKey,
    };
  } finally {
    raw.fill(0);
  }
}

/** The data key, or null if the passphrase or recovery key is wrong. */
export async function unlock(
  userId: string,
  keys: SyncKeys,
  secret: Secret,
): Promise<DataKey | null> {
  return withRawKey(userId, keys, secret, dataKeyFrom);
}

/**
 * The same data key under a new passphrase, or null if `secret` is wrong.
 * Records stay as they are, and the recovery key still works.
 */
export async function changePassphrase(
  userId: string,
  keys: SyncKeys,
  secret: Secret,
  passphrase: string,
): Promise<SyncKeys | null> {
  return withRawKey(userId, keys, secret, async (raw) => ({
    ...keys,
    passphrase: await wrapWithPassphrase(raw, userId, keys.keyId, passphrase),
  }));
}

/** A new recovery key in place of the old one, or null if `secret` is wrong. */
export async function replaceRecoveryKey(
  userId: string,
  keys: SyncKeys,
  secret: Secret,
): Promise<{ keys: SyncKeys; recoveryKey: string } | null> {
  return withRawKey(userId, keys, secret, async (raw) => {
    const { wrapped, recoveryKey } = await wrapWithRecovery(raw, userId, keys.keyId);
    return { keys: { ...keys, recovery: wrapped }, recoveryKey };
  });
}

/**
 * Keys as a server returned them, checked, or null if they aren't any this
 * version can use. Sizes are exact and the iteration count can't be lowered.
 */
export function readKeys(value: unknown): SyncKeys | null {
  if (!isObject(value) || value.version !== CRYPTO_VERSION) return null;
  const { keyId, passphrase, recovery } = value;
  if (typeof keyId !== "string" || !keyId) return null;
  if (!isObject(passphrase) || !isWrappedKey(passphrase) || !isWrappedKey(recovery)) return null;
  const { iterations } = passphrase;
  if (
    typeof iterations !== "number" ||
    !Number.isInteger(iterations) ||
    iterations < PBKDF2_ITERATIONS ||
    iterations > MAX_ITERATIONS
  ) {
    return null;
  }
  return {
    version: CRYPTO_VERSION,
    keyId,
    passphrase: { ...pickWrapped(passphrase), iterations },
    recovery: pickWrapped(recovery),
  };
}

const pickWrapped = ({ salt, iv, key }: WrappedKey): WrappedKey => ({ salt, iv, key });

function isWrappedKey(value: unknown): value is WrappedKey {
  return (
    isObject(value) &&
    hasBytes(value.salt, SALT_BYTES) &&
    hasBytes(value.iv, IV_BYTES) &&
    hasBytes(value.key, KEY_BYTES + TAG_BYTES)
  );
}

/** Unwraps the raw key for `work`, then wipes it. null if `secret` is wrong. */
async function withRawKey<T>(
  userId: string,
  keys: SyncKeys,
  secret: Secret,
  work: (raw: Bytes) => Promise<T>,
): Promise<T | null> {
  let wrapped: WrappedKey;
  let wrapper: CryptoKey;
  let kind: "passphrase" | "recovery";
  if ("passphrase" in secret) {
    kind = "passphrase";
    wrapped = keys.passphrase;
    wrapper = await passphraseWrapper(
      secret.passphrase,
      fromBase64(wrapped.salt)!,
      keys.passphrase.iterations,
    );
  } else {
    const bytes = parseRecoveryKey(secret.recoveryKey);
    if (!bytes) return null;
    kind = "recovery";
    wrapped = keys.recovery;
    wrapper = await recoveryWrapper(bytes, fromBase64(wrapped.salt)!);
  }
  const raw = await decrypt(
    wrapper,
    fromBase64(wrapped.iv)!,
    fromBase64(wrapped.key)!,
    bind("key", kind, userId, keys.keyId),
  );
  if (!raw) return null;
  try {
    return await work(raw);
  } finally {
    raw.fill(0);
  }
}

async function wrapWithPassphrase(raw: Bytes, userId: string, keyId: string, passphrase: string) {
  const salt = random(SALT_BYTES);
  const wrapper = await passphraseWrapper(passphrase, salt, PBKDF2_ITERATIONS);
  const { iv, data } = await encrypt(wrapper, raw, bind("key", "passphrase", userId, keyId));
  return { salt: toBase64(salt), iv, key: data, iterations: PBKDF2_ITERATIONS };
}

async function wrapWithRecovery(raw: Bytes, userId: string, keyId: string) {
  const secret = random(RECOVERY_BYTES);
  const salt = random(SALT_BYTES);
  const wrapper = await recoveryWrapper(secret, salt);
  const { iv, data } = await encrypt(wrapper, raw, bind("key", "recovery", userId, keyId));
  return {
    wrapped: { salt: toBase64(salt), iv, key: data },
    recoveryKey: formatRecoveryKey(secret),
  };
}

const AES = { name: "AES-GCM", length: 256 };
const HMAC = { name: "HMAC", hash: "SHA-256", length: 256 };

async function passphraseWrapper(passphrase: string, salt: Bytes, iterations: number) {
  const secret = utf8(normalizePassphrase(passphrase));
  const base = await crypto.subtle.importKey("raw", secret, "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    base,
    AES,
    false,
    ["encrypt", "decrypt"],
  );
}

/** Already random, so it needs no slow hashing. */
async function recoveryWrapper(secret: Bytes, salt: Bytes) {
  return expand(secret, salt, "recovery", AES, ["encrypt", "decrypt"]);
}

async function dataKeyFrom(raw: Bytes): Promise<DataKey> {
  const none = new Uint8Array(0);
  const [records, ids] = await Promise.all([
    expand(raw, none, "records", AES, ["encrypt", "decrypt"]),
    expand(raw, none, "ids", HMAC, ["sign"]),
  ]);
  return { records, ids };
}

/** A key for one purpose out of a random secret (HKDF). Never extractable. */
async function expand(
  secret: Bytes,
  salt: Bytes,
  purpose: string,
  algorithm: typeof AES | typeof HMAC,
  usages: KeyUsage[],
) {
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt, info: bind(purpose) },
    base,
    algorithm,
    false,
    usages,
  );
}

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

/**
 * The id a record has on the server. The same on every device with this data
 * key, and meaningless without it: ids on the device can say something (a
 * payment's id names its plan), so they're never sent.
 */
export async function recordId(key: DataKey, type: string, localId: string): Promise<string> {
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key.ids, bind("id", type, localId)));
  const hex = Array.from(mac.subarray(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

/** Encrypts a record. A delete is `null`, encrypted like anything else. */
export async function sealRecord(
  key: DataKey,
  label: RecordLabel,
  value: object | null,
): Promise<SealedRecord> {
  return encrypt(key.records, padded(JSON.stringify(value)), bindRecord(label));
}

/**
 * A record's contents, or undefined if it doesn't belong to this key, user,
 * type, id, time and delete flag, or was changed by a single bit.
 */
export async function openRecord(
  key: DataKey,
  label: RecordLabel,
  sealed: SealedRecord,
): Promise<unknown> {
  const iv = fromBase64(sealed.iv);
  const data = fromBase64(sealed.data);
  if (iv?.length !== IV_BYTES || !data) return undefined;
  const bytes = await decrypt(key.records, iv, data, bindRecord(label));
  return bytes ? JSON.parse(new TextDecoder().decode(bytes)) : undefined;
}

const bindRecord = ({ userId, type, id, updatedAt, deleted }: RecordLabel) =>
  bind("record", userId, type, id, updatedAt, deleted);

/** Spaces at the end, which JSON ignores. */
function padded(json: string): Bytes {
  const bytes = utf8(json);
  const out = new Uint8Array(Math.ceil(bytes.length / PAD_BYTES) * PAD_BYTES).fill(0x20);
  out.set(bytes);
  return out;
}

// ---------------------------------------------------------------------------
// The recovery key as text
// ---------------------------------------------------------------------------

/** Crockford's base32: no I, L, O or U to misread. */
const BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Eight groups of four, like "7K3M-Q2ZX-…". */
function formatRecoveryKey(bytes: Bytes): string {
  let text = "";
  let value = 0;
  let bits = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      text += BASE32[(value >>> bits) & 31];
    }
    value &= (1 << bits) - 1;
  }
  return text.match(/.{4}/g)!.join("-");
}

/** Reads one typed or pasted in any case, with or without the dashes. */
function parseRecoveryKey(text: string): Bytes | null {
  const clean = text
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  if (clean.length !== (RECOVERY_BYTES * 8) / 5) return null;
  const bytes = new Uint8Array(RECOVERY_BYTES);
  let value = 0;
  let bits = 0;
  let at = 0;
  for (const char of clean) {
    const five = BASE32.indexOf(char);
    if (five < 0) return null;
    value = (value << 5) | five;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes[at++] = value >>> bits;
      value &= (1 << bits) - 1;
    }
  }
  return bytes;
}

/** What's wrong with a recovery key being typed, or undefined. */
export function recoveryKeyError(text: string): string | undefined {
  if (!text.trim()) return "Enter your recovery key.";
  return parseRecoveryKey(text)
    ? undefined
    : "A recovery key is 32 letters and numbers, in eight groups of four.";
}

// ---------------------------------------------------------------------------
// Bytes
// ---------------------------------------------------------------------------

async function encrypt(key: CryptoKey, plain: Bytes, bound: Bytes): Promise<SealedRecord> {
  const iv = random(IV_BYTES);
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: bound },
    key,
    plain,
  );
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

/** null if the key or the bytes are wrong. Any other trouble is thrown. */
async function decrypt(
  key: CryptoKey,
  iv: Bytes,
  data: Bytes,
  bound: Bytes,
): Promise<Bytes | null> {
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: bound }, key, data),
    );
  } catch (error) {
    if ((error as Error)?.name === "OperationError") return null;
    throw error;
  }
}

/** What something encrypted is for. A JSON list, so no two can read the same. */
const bind = (...parts: (string | number | boolean)[]) =>
  utf8(JSON.stringify(["stacked", CRYPTO_VERSION, ...parts]));

const utf8 = (text: string): Bytes => new TextEncoder().encode(text);

const random = (length: number): Bytes => crypto.getRandomValues(new Uint8Array(length));

/** In pieces: a large record is too many arguments for one call. */
function toBase64(bytes: Bytes): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(text);
}

function fromBase64(text: string): Bytes | null {
  try {
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

const hasBytes = (value: unknown, length: number): boolean =>
  typeof value === "string" && fromBase64(value)?.length === length;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
