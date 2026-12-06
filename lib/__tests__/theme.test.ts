import { describe, expect, it } from "vitest";
import {
  applyTheme,
  isIosHomeScreenApp,
  parseThemePreference,
  readThemePreference,
  resolveTheme,
  restoreStatusBarMark,
  saveThemePreference,
  STATUS_BAR_META,
  STATUS_BAR_NOTE,
  STATUS_BAR_STYLE,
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

/** A fake <meta> with a content attribute. */
const fakeMeta = (content = "") => ({
  content,
  setAttribute(_: string, v: string) {
    this.content = v;
  },
});

/** Runs the inline head script against a fake document and window. */
function runScript({
  stored,
  systemDark,
  storageThrows = false,
  standalone,
}: {
  stored?: string;
  systemDark: boolean;
  storageThrows?: boolean;
  /** navigator.standalone: true in the iOS home-screen app, missing elsewhere. */
  standalone?: boolean;
}) {
  const attrs: Record<string, string> = {};
  const metas = [fakeMeta(), fakeMeta()];
  /** What the script appends to <head>. */
  const head: { name: string; content: string; setAttribute(k: string, v: string): void }[] = [];
  const statusBars = () => head.filter((m) => m.name === STATUS_BAR_META);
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
    head: { appendChild: (el: (typeof head)[number]) => head.push(el) },
    querySelectorAll: (selector: string) =>
      selector === 'meta[name="theme-color"]' ? metas : [],
    querySelector: (selector: string) =>
      selector === `meta[name="${STATUS_BAR_META}"]` ? (statusBars()[0] ?? null) : null,
    createElement: (tag: string) => {
      expect(tag).toBe("meta");
      return {
        name: "",
        content: "",
        setAttribute(k: string, v: string) {
          if (k === "name") this.name = v;
          if (k === "content") this.content = v;
        },
      };
    },
    addEventListener: (type: string, fn: () => void) => {
      listeners[type] = fn;
    },
  };
  let store = stored;
  const localStorage = {
    getItem: (k: string) => {
      if (storageThrows) throw new Error("SecurityError");
      return k === THEME_KEY ? (store ?? null) : null;
    },
  };
  const window: Record<string, unknown> = { matchMedia: () => media };
  const navigator = standalone === undefined ? {} : { standalone };
  new Function("document", "window", "localStorage", "navigator", THEME_SCRIPT)(
    document,
    window,
    localStorage,
    navigator,
  );
  return {
    theme: () => attrs["data-theme"],
    colorScheme: () => root.style.colorScheme,
    metaColors: () => metas.map((m) => m.content),
    statusBar: () => statusBars()[0]?.content,
    statusBarCount: () => statusBars().length,
    statusBarMark: () => attrs["data-status-bar"],
    window,
    osChanges(dark: boolean) {
      media.matches = dark;
      listeners.change?.();
    },
    /** The choice changes, then the DOM finishes parsing (re-applies). */
    choose(value: string) {
      store = value;
      listeners.DOMContentLoaded?.();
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
        expect(page.statusBar()).toBe(STATUS_BAR_STYLE[expected]);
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
    expect(system.statusBar()).toBe("black-translucent");

    const light = runScript({ stored: "light", systemDark: false });
    light.osChanges(true);
    expect(light.theme()).toBe("light");
    expect(light.statusBar()).toBe("default");
  });

  it("adds one status bar tag to <head>, and keeps re-using it", () => {
    const page = runScript({ stored: "dark", systemDark: false });
    expect(page.statusBarCount()).toBe(1);
    page.choose("light");
    page.osChanges(true);
    expect(page.statusBarCount()).toBe(1);
    expect(page.statusBar()).toBe("default");
  });

  it("sets the status bar tag: black-translucent for dark, default for light", () => {
    expect(runScript({ stored: "dark", systemDark: false }).statusBar()).toBe("black-translucent");
    expect(runScript({ stored: "light", systemDark: true }).statusBar()).toBe("default");
    expect(runScript({ stored: "system", systemDark: true }).statusBar()).toBe("black-translucent");
    expect(runScript({ stored: "system", systemDark: false }).statusBar()).toBe("default");
  });

  it("marks the launch's status bar in the iOS home-screen app only", () => {
    const app = runScript({ stored: "light", systemDark: false, standalone: true });
    expect(app.statusBarMark()).toBe("default");
    expect(app.window.__stackedStatusBar).toBe("default");
    expect(runScript({ stored: "dark", systemDark: false, standalone: true }).statusBarMark()).toBe(
      "black-translucent",
    );
    // Safari tabs (standalone false) and every other browser: no mark.
    expect(runScript({ stored: "light", systemDark: false, standalone: false }).statusBarMark()).toBeUndefined();
    expect(runScript({ stored: "light", systemDark: false }).statusBarMark()).toBeUndefined();
  });

  it("keeps the launch's mark when the theme changes later; the tag follows", () => {
    const app = runScript({ stored: "dark", systemDark: false, standalone: true });
    app.choose("light");
    expect(app.theme()).toBe("light");
    expect(app.statusBar()).toBe("default");
    // The bar on screen is still the one iOS opened with.
    expect(app.statusBarMark()).toBe("black-translucent");
    app.osChanges(true);
    expect(app.statusBarMark()).toBe("black-translucent");
  });
});

/** A fake document for applyTheme and restoreStatusBarMark. */
function fakeDocument(launched?: unknown) {
  const attrs: Record<string, string> = {};
  const themeColors = [fakeMeta(), fakeMeta()];
  const statusBar = fakeMeta(STATUS_BAR_STYLE.dark);
  const doc = {
    defaultView: launched === undefined ? {} : { __stackedStatusBar: launched },
    documentElement: {
      style: { colorScheme: "" },
      setAttribute: (k: string, v: string) => {
        attrs[k] = v;
      },
    },
    querySelectorAll: (selector: string) =>
      selector === 'meta[name="theme-color"]'
        ? themeColors
        : selector === `meta[name="${STATUS_BAR_META}"]`
          ? [statusBar]
          : [],
  };
  return { doc: doc as unknown as Document, attrs, themeColors, statusBar };
}

describe("applyTheme", () => {
  it("sets the theme, the toolbar colour and the status bar tag, not the launch mark", () => {
    for (const theme of ["light", "dark"] as const) {
      const f = fakeDocument();
      applyTheme(theme, f.doc);
      expect(f.attrs["data-theme"]).toBe(theme);
      expect(f.themeColors.map((m) => m.content)).toEqual([
        THEME_PAGE_COLOR[theme],
        THEME_PAGE_COLOR[theme],
      ]);
      expect(f.statusBar.content).toBe(STATUS_BAR_STYLE[theme]);
      expect(f.attrs).not.toHaveProperty("data-status-bar");
    }
  });
});

describe("restoreStatusBarMark", () => {
  it("puts back the style the head script saw at launch", () => {
    const f = fakeDocument("default");
    restoreStatusBarMark(f.doc);
    expect(f.attrs["data-status-bar"]).toBe("default");
  });

  it("does nothing outside the home-screen app or for a stray value", () => {
    for (const launched of [undefined, "black", 1]) {
      const f = fakeDocument(launched);
      restoreStatusBarMark(f.doc);
      expect(f.attrs).not.toHaveProperty("data-status-bar");
    }
  });
});

describe("isIosHomeScreenApp", () => {
  it("is true only when navigator.standalone is true", () => {
    expect(isIosHomeScreenApp({ standalone: true })).toBe(true);
    expect(isIosHomeScreenApp({ standalone: false })).toBe(false);
    expect(isIosHomeScreenApp({})).toBe(false);
    expect(isIosHomeScreenApp(undefined)).toBe(false);
  });

  it("has the line for Settings", () => {
    expect(STATUS_BAR_NOTE).toBe("The status bar updates the next time you open Stacked.");
  });
});
