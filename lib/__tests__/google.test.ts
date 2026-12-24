import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { googleClientId, newNonce } from "@/lib/google";

const ID = "1234567890-example.apps.googleusercontent.com";

describe("the client ID", () => {
  it("is used when it looks like one, whatever spaces were pasted with it", () => {
    expect(googleClientId(ID)).toBe(ID);
    expect(googleClientId(` ${ID}\n`)).toBe(ID);
  });

  it("is ignored otherwise: Google sign-in then uses the full page", () => {
    for (const raw of [undefined, "", "  ", "1234567890", `https://${ID}`, `${ID}/x`, `${ID}, ${ID}`]) {
      expect(googleClientId(raw), String(raw)).toBeUndefined();
    }
  });

  it("never accepts a client secret", () => {
    expect(googleClientId("GOCSPX-example")).toBeUndefined();
  });
});

describe("the nonce", () => {
  it("is hashed the way the auth server checks it: SHA-256, in lowercase hex", async () => {
    const { raw, hashed } = await newNonce();
    expect(hashed).toBe(createHash("sha256").update(raw).digest("hex"));
    expect(hashed).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is 32 random bytes, new every time", async () => {
    const all = await Promise.all(Array.from({ length: 200 }, newNonce));
    expect(new Set(all.map((n) => n.raw)).size).toBe(200);
    for (const { raw } of all) expect(raw).toMatch(/^[0-9a-f]{64}$/);
  });
});
