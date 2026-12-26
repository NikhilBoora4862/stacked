import { inject, test as base } from "vitest";
import { connect, sleep } from "../../scripts/chrome.mjs";

/*
 * The app, used the way a person does: links, buttons, keys and the browser's
 * Back, never a reload. Things are found by what they say, and only if they
 * can be seen. A step that can't be done yet is tried again for a while, then
 * fails with what's on the page.
 */

const PATIENCE_MS = 10_000;

/** What each page is called. The address changes a moment before the page does. */
const HEADINGS: Record<string, string> = {
  "/": "Dashboard",
  "/plans": "Plans",
  "/plans/new": "Add a plan",
  "/plans/new?from=check": "Add a plan",
  "/plans/view?id=demo-laptop": "Apple",
  "/plans/view?id=demo-clothes": "Zara",
  "/plans/edit?id=demo-laptop": "Edit plan",
  "/plans/edit?id=demo-clothes": "Edit plan",
  "/check": "Can I afford it?",
  "/loans": "Loans",
  "/loans/view?id=demo-car": "Honda Civic",
  "/loans/view?id=demo-student": "Student loans",
  "/loans/view?id=demo-card": "Everyday card",
  "/subscriptions": "Subscriptions",
  "/calendar": "Calendar",
  "/paycheck": "Paycheck",
  "/import": "Import a statement",
};

declare global {
  interface Window {
    look: ReturnType<typeof finders>;
  }
}

/** Runs in every page before the app does: how the tests find things. */
function finders() {
  const shown = <E extends Element>(selector: string, within: ParentNode = document) =>
    [...within.querySelectorAll<E>(selector)].filter((e) => e.checkVisibility());
  /** What's open over the page, oldest first. A toast is a dialog too, but not one of these. */
  const dialogs = () =>
    shown<HTMLElement>("[role=dialog][data-open], [role=alertdialog][data-open]").filter(
      (e) => !e.closest("[role=region]"),
    );
  /** The dialog on top, or the page when there isn't one. */
  const top = () => dialogs().at(-1) ?? document;
  return {
    shown,
    dialogs,
    titles: () => dialogs().map((e) => e.querySelector("h2")?.textContent ?? "(no title)"),
    heading: () => shown("h1")[0]?.textContent ?? null,
    link: (href: string) =>
      shown<HTMLAnchorElement>("a[href]").find((a) => a.getAttribute("href") === href),
    /** A button or link by its words, or by how its spoken name starts. */
    button: (name: string) =>
      shown<HTMLButtonElement>("button, a[href]", top()).find(
        (e) => !e.disabled && (e.textContent.trim() === name || e.ariaLabel?.startsWith(name)),
      ),
    /** Where to press a button with the mouse: its middle, once nothing covers it. */
    middle: (name: string) => {
      const button = window.look.button(name);
      button?.scrollIntoView({ block: "center", behavior: "instant" });
      const box = button?.getBoundingClientRect();
      if (!box) return null;
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      return button?.contains(document.elementFromPoint(at.x, at.y)) ? at : null;
    },
    /** The field a label belongs to. */
    field: (label: string) =>
      shown<HTMLLabelElement>("label", top()).find((l) => l.textContent === label)
        ?.control as HTMLInputElement | null | undefined,
  };
}

const KEYS = {
  Enter: { code: "Enter", windowsVirtualKeyCode: 13, text: "\r" },
  k: { code: "KeyK", windowsVirtualKeyCode: 75, text: undefined },
  n: { code: "KeyN", windowsVirtualKeyCode: 78, text: "n" },
};
const COMMAND = 4;

interface Thrown {
  text: string;
  exception?: { description?: string };
}
const described = (e: Thrown) => e.exception?.description ?? e.text;

export class App {
  constructor(
    private readonly send: (method: string, params?: object) => Promise<unknown>,
  ) {}

  private async evaluate(expression: string) {
    const { result, exceptionDetails } = (await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { result: { value: unknown }; exceptionDetails?: Thrown };
    if (exceptionDetails) throw new Error(described(exceptionDetails));
    return result.value;
  }

  /** Runs `fn` in the page. It can't use anything from outside itself but its arguments. */
  run<A extends unknown[], T>(fn: (...args: A) => T, ...args: A) {
    return this.evaluate(`(${fn})(...${JSON.stringify(args)})`) as Promise<Awaited<T>>;
  }

  /** Runs `fn` in the page until it finds something. `what` is for the message if it never does. */
  async until<A extends unknown[]>(what: string, fn: (...args: A) => unknown, ...args: A) {
    let error: unknown;
    for (const start = Date.now(); Date.now() - start < PATIENCE_MS; await sleep(50)) {
      try {
        if (await this.evaluate(`Boolean((${fn})(...${JSON.stringify(args)}))`)) return;
      } catch (err) {
        // The page may be between two documents.
        error = err;
      }
    }
    const now = await this.run(() => ({
      at: location.pathname + location.search,
      open: window.look.titles(),
      says: document.querySelector("main")?.innerText.replace(/\s+/g, " ").slice(0, 400),
    }));
    throw new Error(`Waited for ${what}, but it didn't come. ${JSON.stringify(now, null, 2)}`, {
      cause: error,
    });
  }

  /** Opens the app with the sample data. */
  async start(address: string) {
    await this.send("Page.navigate", { url: address });
    await this.press("Try with sample data");
    await this.until("the sample data", () => window.look.button("Exit sample data"));
    await this.at("/");
    // Next fetches the pages there are links to ahead of time, and has them by
    // the time a person clicks. It keeps a page differently if it doesn't.
    await this.until("the app to stop fetching", () => {
      const fetched = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      return performance.now() - Math.max(...fetched.map((e) => e.responseEnd)) > 300;
    });
  }

  /** Waits for a page: its address, its heading, the end of the page change, and its data. */
  async at(address: string) {
    const heading = HEADINGS[address];
    if (!heading) throw new Error(`What is the page ${address} called? Add it to HEADINGS.`);
    await this.until(
      `the page ${address}, "${heading}"`,
      (address, heading) =>
        location.pathname + location.search === address &&
        window.look.heading() === heading &&
        !document.documentElement.dataset.pageTransition &&
        !window.look.shown("#main [aria-busy=true]").length,
      address,
      heading,
    );
  }

  /** Clicks the link to `address` and waits for the page. */
  async follow(address: string) {
    await this.until(
      `a link to ${address}`,
      (address) => {
        const link = window.look.link(address);
        link?.click();
        return link;
      },
      address,
    );
    await this.at(address);
  }

  async back(address: string) {
    await this.run(() => history.back());
    await this.at(address);
  }

  async forward(address: string) {
    await this.run(() => history.forward());
    await this.at(address);
  }

  async press(name: string) {
    await this.until(
      `the button "${name}"`,
      (name) => {
        const button = window.look.button(name);
        button?.click();
        return button;
      },
      name,
    );
  }

  async key(key: keyof typeof KEYS, modifiers = 0) {
    const { text, ...rest } = KEYS[key];
    const event = { key, modifiers, ...rest };
    await this.send("Input.dispatchKeyEvent", {
      type: text ? "keyDown" : "rawKeyDown",
      ...event,
      text,
    });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
  }

  /** Finds something in the ⌘K palette and chooses it. */
  async choose(name: string) {
    await this.key("k", COMMAND);
    await this.until("the palette", () => {
      const search = window.look.shown<HTMLElement>("input[role=combobox][aria-controls]")[0];
      return document.activeElement === search;
    });
    await this.send("Input.insertText", { text: name });
    await this.until(
      `"${name}" in the palette`,
      (name) =>
        window.look.shown("[role=option][aria-selected=true]")[0]?.textContent?.startsWith(name),
      name,
    );
    await this.key("Enter");
  }

  /** Replaces what's in a field, found by its label. */
  async fill(label: string, text: string) {
    await this.until(
      `a field labelled "${label}"`,
      (label) => {
        const field = window.look.field(label);
        field?.focus();
        field?.select();
        return field && document.activeElement === field;
      },
      label,
    );
    await this.send("Input.insertText", { text });
  }

  /** What's in a field, or null when there's no such field. */
  value(label: string) {
    return this.run((label) => window.look.field(label)?.value ?? null, label);
  }

  heading() {
    return this.run(() => window.look.heading());
  }

  /** The titles of the dialogs and sheets that are open, after a moment for one to open by itself. */
  async dialogs() {
    await sleep(300);
    return this.run(() => window.look.titles());
  }

  /** Waits for a dialog or sheet to be open and done moving. */
  async dialog(title: string) {
    await this.until(
      `the dialog "${title}"`,
      (title) => {
        const dialog = window.look.dialogs().at(-1);
        return (
          window.look.titles().at(-1) === title &&
          dialog?.getAnimations().every((a) => a.playState !== "running")
        );
      },
      title,
    );
  }

  /** Closes the sheet on top and waits until it has gone. */
  async closeSheet() {
    await this.press("Close");
    await this.until("the sheet to close", () => !window.look.dialogs().length);
  }

  /** Opens the confirm step of a hold-to-delete button, as the keyboard does. */
  async askToDelete(what: "plan" | "loan" | "card") {
    await this.until(
      `the button to delete the ${what}`,
      (name) => {
        const button = window.look.button(name);
        button?.focus();
        return button && document.activeElement === button;
      },
      `Delete ${what}: hold`,
    );
    await this.key("Enter");
  }

  /** Presses a button with the mouse and doesn't let go. */
  async pressAndHold(name: string) {
    await this.until(
      `the button "${name}", with nothing over it`,
      (name) => window.look.middle(name),
      name,
    );
    const at = await this.run((name) => window.look.middle(name)!, name);
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
    await this.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      ...at,
      button: "left",
      clickCount: 1,
    });
  }
}

type OnCleanup = (cleanup: () => Promise<void>) => void;

/** A window with an empty browser profile, the app in it, and the sample data in the app. */
async function open(width: number, onCleanup: OnCleanup): Promise<App> {
  const chrome = connect(inject("chrome"));
  await chrome.ready;
  const { browserContextId } = await chrome.send("Target.createBrowserContext");
  const errors: string[] = [];
  onCleanup(async () => {
    await chrome.send("Target.disposeBrowserContext", { browserContextId });
    chrome.close();
    if (errors.length) throw new Error(`The page threw:\n${errors.join("\n")}`);
  });
  const { targetId } = await chrome.send("Target.createTarget", {
    url: "about:blank",
    browserContextId,
  });
  const { sessionId } = await chrome.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (method: string, params: object = {}) => chrome.send(method, params, sessionId);
  chrome.on("Runtime.exceptionThrown", sessionId, (event: { exceptionDetails: Thrown }) => {
    errors.push(described(event.exceptionDetails));
  });

  const mobile = width < 768;
  await Promise.all([
    send("Page.enable"),
    send("Runtime.enable"),
    // Several windows are open at once, and each has to act like the one in front.
    send("Emulation.setFocusEmulationEnabled", { enabled: true }),
    send("Emulation.setTouchEmulationEnabled", { enabled: mobile }),
    send("Emulation.setDeviceMetricsOverride", {
      width,
      height: mobile ? 844 : 900,
      deviceScaleFactor: 1,
      mobile,
    }),
    send("Page.addScriptToEvaluateOnNewDocument", { source: `window.look = (${finders})()` }),
  ]);
  const app = new App(send);
  await app.start(inject("base"));
  return app;
}

/** A test with the app open on a laptop (`app`) or a phone (`phone`), with the sample data. */
export const test = base
  .extend("app", ({}, { onCleanup }) => open(1440, onCleanup))
  .extend("phone", ({}, { onCleanup }) => open(390, onCleanup));
