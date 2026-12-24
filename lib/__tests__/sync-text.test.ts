import { describe, expect, it } from "vitest";
import { IMPORT_SYNCS, keptWhere, removedFrom } from "@/lib/messages";
import {
  CHANGED_SINCE,
  deletionRefusal,
  FOREIGN,
  keyChangeRefusal,
  momentText,
  problemText,
  problemTitle,
  refusalText,
  STATEMENTS_STAY,
  syncLines,
  UNREADABLE,
} from "@/lib/sync-text";
import type { ProblemKind } from "@/lib/sync-engine";

const at = (text: string) => new Date(text).getTime();
const NOW = at("2026-12-24T15:42:00");
const KINDS: ProblemKind[] = ["offline", "busy", "unavailable", "signed-out", "key-changed", "full", "failed"];

describe("when it last synced", () => {
  it("reads like a person would say it, in local time", () => {
    expect(momentText(at("2026-12-24T09:05:00"), NOW)).toBe("today at 9:05 AM");
    expect(momentText(at("2026-12-23T23:59:00"), NOW)).toBe("yesterday at 11:59 PM");
    expect(momentText(at("2026-12-20T00:00:00"), NOW)).toBe("Dec 20 at 12:00 AM");
    expect(momentText(at("2025-12-24T12:30:00"), NOW)).toBe("Dec 24, 2025 at 12:30 PM");
    // Yesterday was last year.
    expect(momentText(at("2026-12-31T08:00:00"), at("2027-01-01T08:00:00"))).toBe("yesterday at 8:00 AM");
  });
});

describe("deleting an account that didn't work", () => {
  it("only says nothing was deleted when that's certain", () => {
    expect(deletionRefusal("unavailable")).toMatch(/Nothing was deleted/);
    // The answer can get lost after the account is gone.
    for (const kind of KINDS.filter((k) => k !== "unavailable")) {
      expect(deletionRefusal(kind), kind).not.toMatch(/nothing was deleted/i);
    }
    expect(deletionRefusal("offline")).toMatch(/may still be there/);
  });
});

describe("changing a key that didn't work", () => {
  it("says so when the new one may be in use all the same", () => {
    for (const what of ["passphrase", "recovery"] as const) {
      for (const kind of KINDS) {
        const unknown = kind === "offline" || kind === "busy";
        expect(/may or may not have changed\. Keep both/.test(keyChangeRefusal(kind, what)), `${what} ${kind}`).toBe(unknown);
      }
    }
    expect(keyChangeRefusal("busy", "recovery")).toMatch(/your recovery key may/);
    expect(keyChangeRefusal("offline", "passphrase")).toMatch(/your passphrase may/);
  });
});

describe("where things are kept", () => {
  it("follows whether this device syncs", () => {
    expect(keptWhere("Your pay info", false)).toBe("Your pay info stays on this device.");
    expect(keptWhere("Your pay info", true)).toBe("Your pay info is encrypted before it leaves this device.");
    expect(`This removes it from ${removedFrom(false)}.`).toBe("This removes it from this device.");
    expect(`This removes it from ${removedFrom(true)}.`).toBe(
      "This removes it from this device and every other one you sync.",
    );
  });
});

describe("what a device that syncs says", () => {
  const on = { phase: "on", syncing: false, problem: null, syncedAt: at("2026-12-24T15:40:00"), unreadable: false } as const;

  it("synced, syncing, offline and error each read differently", () => {
    expect(syncLines(on, NOW)).toEqual({ title: "Synced", text: "Last synced today at 3:40 PM." });
    expect(syncLines({ ...on, syncing: true }, NOW).title).toBe("Syncing…");
    expect(syncLines({ ...on, syncing: true, syncedAt: null }, NOW).text).toBe("The first time can take a moment.");
    const offline = syncLines({ ...on, problem: "offline" }, NOW);
    expect(offline.title).toBe("Offline");
    expect(offline.text).toMatch(/saved on this device.*Last synced today at 3:40 PM\.$/);
    expect(syncLines({ ...on, problem: "failed", syncedAt: null }, NOW)).toEqual({
      title: "Couldn't sync",
      text: "Something went wrong. Nothing on this device was lost.",
    });
    expect(syncLines({ ...on, syncedAt: null }, NOW).title).toBe("Waiting to sync");
  });

  it("before the database is set up, says sync isn't available yet", () => {
    expect(problemTitle("unavailable")).toBe("Sync isn't available yet");
  });

  it("every problem has words, in full sentences and the site's style", () => {
    const keyChange = (what: "passphrase" | "recovery") => (kind: ProblemKind) => keyChangeRefusal(kind, what);
    const texts = [problemText, refusalText, deletionRefusal, keyChange("passphrase"), keyChange("recovery")].flatMap(
      (say) => KINDS.map(say),
    );
    for (const text of [...texts, STATEMENTS_STAY, UNREADABLE, IMPORT_SYNCS, FOREIGN, CHANGED_SINCE]) {
      expect(text).toMatch(/^[A-Z].*\.$/);
      expect(text).not.toMatch(/·|→|undefined|error code/i);
    }
  });
});
