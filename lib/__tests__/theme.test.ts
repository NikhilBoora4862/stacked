import { describe, expect, it } from "vitest";
import {
  parseThemePreference,
  readThemePreference,
  resolveTheme,
  saveThemePreference,
  THEME_KEY,
  THEME_PAGE_COLOR,
  THEME_SCRIPT,
  type ThemeStorage,
} from "@/lib/theme";

function memoryStorage(initial: Record<string, string> = {}): ThemeStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

const blocked: ThemeStorage = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
  removeItem: () => {
    throw new Error("SecurityError");
  },
};

describe("parseThemePreference", () => {
  it("keeps the three valid values", () => {
    expect(parseThemePreference("light")).toBe("light");
    expect(parseThemePreference("dark")).toBe("dark");
    expect(parseThemePreference("system")).toBe("system");
  });

  it("falls back to system for anything else", () => {
    for (const raw of [null, undefined, "", "Dark", "auto", "1", 1, {}]) {
      expect(parseThemePreference(raw)).toBe("system");
    }
  });
});

describe("resolveTheme", () => {
  it("system follows the device", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("a saved choice wins over the device", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("readThemePreference", () => {
  it("reads a valid saved value", () => {
    expect(readThemePreference(memoryStorage({ [THEME_KEY]: "dark" }))).toBe("dark");
    expect(readThemePreference(memoryStorage({ [THEME_KEY]: "light" }))).toBe("light");
  });

  it("is system when missing, invalid, blocked or unavailable", () => {
    expect(readThemePreference(memoryStorage())).toBe("system");
    expect(readThemePreference(memoryStorage({ [THEME_KEY]: "purple" }))).toBe("system");
    expect(readThemePreference(blocked)).toBe("system");
    expect(readThemePreference(null)).toBe("system");
  });
});

describe("saveThemePreference", () => {
  it("stores light and dark, and removes the key for system", () => {
    const storage = memoryStorage();
    saveThemePreference("dark", storage);
    expect(storage.data[THEME_KEY]).toBe("dark");
    saveThemePreference("light", storage);
    expect(storage.data[THEME_KEY]).toBe("light");
    saveThemePreference("system", storage);
    expect(THEME_KEY in storage.data).toBe(false);
  });

  it("never throws when storage is blocked", () => {
    expect(() => saveThemePreference("dark", blocked)).not.toThrow();
    expect(() => saveThemePreference("system", null)).not.toThrow();
  });
});

/** Runs the inline head script against a fake document and window. */
function runScript({
  stored,
  systemDark,
  storageThrows = false,
}: {
  stored?: string;
  systemDark: boolean;
  storageThrows?: boolean;
}) {
  const attrs: Record<string, string> = {};
  const metas = [0, 1].map(() => ({
    content: "",
    setAttribute(_: string, v: string) {
      this.content = v;
    },
  }));
  const listeners: Record<string, () => void> = {};
  const media = {
    matches: systemDark,
    addEventListener: (_: string, fn: () => void) => {
      listeners.change = fn;
    },
  };
  const root = {
    style: { colorScheme: "" },
    setAttribute: (k: string, v: string) => {
      attrs[k] = v;
    },
  };
  const document = {
    documentElement: root,
    querySelectorAll: () => metas,
    addEventListener: (type: string, fn: () => void) => {
      listeners[type] = fn;
    },
  };
  const localStorage = {
    getItem: (k: string) => {
      if (storageThrows) throw new Error("SecurityError");
      return k === THEME_KEY ? (stored ?? null) : null;
    },
  };
  const window = { matchMedia: () => media };
  new Function("document", "window", "localStorage", THEME_SCRIPT)(
    document,
    window,
    localStorage,
  );
  return {
    theme: () => attrs["data-theme"],
    colorScheme: () => root.style.colorScheme,
    metaColors: () => metas.map((m) => m.content),
    osChanges(dark: boolean) {
      media.matches = dark;
      listeners.change?.();
    },
  };
}

describe("THEME_SCRIPT (the inline head script)", () => {
  it("agrees with resolveTheme for every stored value and device setting", () => {
    for (const stored of [undefined, "system", "light", "dark", "nonsense"]) {
      for (const systemDark of [false, true]) {
        const page = runScript({ stored, systemDark });
        const expected = resolveTheme(parseThemePreference(stored), systemDark);
        expect(page.theme()).toBe(expected);
        expect(page.colorScheme()).toBe(expected);
        expect(page.metaColors()).toEqual([
          THEME_PAGE_COLOR[expected],
          THEME_PAGE_COLOR[expected],
        ]);
      }
    }
  });

  it("falls back to the device when storage is blocked", () => {
    expect(runScript({ systemDark: true, storageThrows: true }).theme()).toBe("dark");
  });

  it("follows the device while on system, and not after a choice", () => {
    const system = runScript({ systemDark: false });
    system.osChanges(true);
    expect(system.theme()).toBe("dark");

    const light = runScript({ stored: "light", systemDark: false });
    light.osChanges(true);
    expect(light.theme()).toBe("light");
  });
});
