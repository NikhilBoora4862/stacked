import { describe, expect } from "vitest";
import { test, type App } from "./support/app";

/*
 * Next keeps the last pages you've left in the document, hidden, with their
 * dialogs, sheets and half-typed forms as they were. These tests hold what
 * components/use-visit.ts promises: opened from a link or a button, a page
 * starts fresh, for this record or another. Back returns to it as it was left.
 */

const APPLE = "/plans/view?id=demo-laptop";
const ZARA = "/plans/view?id=demo-clothes";
const EDIT_APPLE = "/plans/edit?id=demo-laptop";
const EDIT_ZARA = "/plans/edit?id=demo-clothes";
const HONDA = "/loans/view?id=demo-car";
const STUDENT = "/loans/view?id=demo-student";
const CARD = "/loans/view?id=demo-card";

declare global {
  interface Window {
    release: () => void;
    releaseAfterNextWrite: () => Promise<void>;
  }
}

/**
 * Runs in the page: makes the app wait to read or write plans, until
 * release(). releaseAfterNextWrite() lets one waiting write through first.
 */
async function holdPlans() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("stacked-demo");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  // A write transaction that's kept busy: every other one has to wait for it.
  const hold = () => {
    let held = true;
    const plans = db.transaction("plans", "readwrite").objectStore("plans");
    const keep = () => {
      if (held) plans.count().onsuccess = keep;
    };
    keep();
    return () => {
      held = false;
    };
  };
  const first = hold();
  window.releaseAfterNextWrite = async () => {
    // Time for the write to get in line, ahead of the next hold.
    await new Promise((r) => setTimeout(r, 300));
    window.release = hold();
    first();
  };
}

/** Waits for the page of a plan that was just saved. Its id isn't known. */
async function planPage(app: App, store: string) {
  await app.until(
    `${store}'s page`,
    (store) =>
      location.pathname === "/plans/view" &&
      !document.documentElement.dataset.pageTransition &&
      window.look.heading() === store,
    store,
  );
}

/** Fills in the plan form that's open and saves it. */
async function savePlan(app: App, store: string) {
  await app.fill("Store", store);
  await app.fill("Purchase total", "120");
  await app.press("Save plan");
  await planPage(app, store);
}

/** Deletes what the page is about, through its dialog. */
async function deleteThis(app: App, what: "plan" | "loan" | "card", name: string) {
  await app.askToDelete(what);
  await app.dialog(`Delete ${name}?`);
  await app.press(`Delete ${what}`);
  await app.at(what === "plan" ? "/plans" : "/loans");
}

describe("a plan's page", () => {
  test("a new plan opens without the deleted one's dialog", async ({ app }) => {
    await app.follow("/plans");
    await app.follow(APPLE);
    await deleteThis(app, "plan", "Apple");
    await app.press("Add plan");
    await app.at("/plans/new");
    await savePlan(app, "Brand New");
    expect(await app.dialogs()).toEqual([]);
  });

  test("another plan from the list opens without the deleted one's dialog", async ({ app }) => {
    await app.follow("/plans");
    await app.follow(APPLE);
    await deleteThis(app, "plan", "Apple");
    await app.follow(ZARA);
    expect(await app.dialogs()).toEqual([]);
  });

  test("a plan brought back with Undo opens without its delete dialog", async ({ app }) => {
    await app.follow("/plans");
    await app.follow(APPLE);
    await deleteThis(app, "plan", "Apple");
    await app.press("Undo");
    await app.follow(APPLE);
    expect(await app.dialogs()).toEqual([]);
  });

  test("a delete dialog left with Back isn't waiting on return", async ({ app }) => {
    await app.follow("/plans");
    await app.follow(APPLE);
    await app.askToDelete("plan");
    await app.dialog("Delete Apple?");
    await app.back("/plans");
    await app.forward(APPLE);
    expect(await app.dialogs()).toEqual([]);
    await app.follow("/plans");
    await app.follow(APPLE);
    expect(await app.dialogs()).toEqual([]);
  });

  test("a hold cut short by moving to another plan deletes nothing", async ({ app }) => {
    await app.follow("/plans");
    await app.follow(APPLE);
    await app.choose("Zara");
    await app.at(ZARA);
    await app.pressAndHold("Delete plan");
    await app.until("the hold to start", () =>
      window.look.shown("button").some((b) => b.textContent === "Keep holding…"),
    );
    await app.back(APPLE);
    // The hold takes a second. Nothing should come of it.
    await app.run(() => new Promise((r) => setTimeout(r, 1500)));
    await app.at(APPLE);
    await app.follow("/plans");
    await app.follow(ZARA);
    expect(await app.heading()).toBe("Zara");
  });

  test("Back to a plan that was deleted says it's gone", async ({ app }) => {
    await app.follow("/plans");
    await app.follow(APPLE);
    await app.follow("/plans");
    await app.follow(APPLE);
    await deleteThis(app, "plan", "Apple");
    await app.run(() => history.go(-2));
    await app.until("a page that says it's gone", () =>
      document.querySelector("main")?.innerText.includes("Plan not found"),
    );
  });

  test("a half-typed extra payment stays off a plan added from the phone's +", async ({
    phone,
  }) => {
    await phone.follow("/plans");
    await phone.follow(APPLE);
    await phone.fill("Amount", "12.34");
    await phone.press("Add a plan");
    await phone.dialog("Add a plan");
    await phone.fill("Store", "Brand New");
    await phone.fill("Purchase total", "120");
    // With storage this slow, the new plan's page opens before it has been
    // read back. That's when what was typed used to come along.
    await phone.run(holdPlans);
    await phone.press("Save plan");
    await phone.run(() => window.releaseAfterNextWrite());
    await phone.until("the new page", () => !location.search.includes("demo-laptop"));
    await phone.run(() => window.release());
    await planPage(phone, "Brand New");
    expect(await phone.value("Amount")).toBe("");
  });
});

describe("adding and editing plans", () => {
  test("two plans can be added without a reload", async ({ app }) => {
    await app.press("Add plan");
    await app.at("/plans/new");
    await savePlan(app, "First One");
    await app.press("Add plan");
    await app.at("/plans/new");
    expect(await app.value("Store")).toBe("");
    await savePlan(app, "Second One");
  });

  test("a half-typed plan is gone when Add plan is opened again", async ({ app }) => {
    await app.press("Add plan");
    await app.at("/plans/new");
    await app.fill("Store", "Half typed");
    await app.follow("/plans");
    await app.press("Add plan");
    await app.at("/plans/new");
    expect(await app.value("Store")).toBe("");
  });

  test("Back from a plan just added offers an empty form, not a saved one", async ({ app }) => {
    await app.press("Add plan");
    await app.at("/plans/new");
    await savePlan(app, "First One");
    await app.back("/plans/new");
    expect(await app.value("Store")).toBe("");
    await savePlan(app, "Second One");
  });

  test('"Can I afford it?" fills in the form after an ordinary Add plan', async ({ app }) => {
    await app.press("Add plan");
    await app.at("/plans/new");
    await app.choose("Can I afford it?");
    await app.at("/check");
    await app.fill("Price", "345");
    await app.press("Add this plan");
    await app.at("/plans/new?from=check");
    expect(await app.value("Purchase total")).toBe("345.00");
  });

  test("a plan can be edited twice without a reload", async ({ app }) => {
    await app.follow("/plans");
    await app.follow(APPLE);
    for (const store of ["Apple Two", "Apple Three"]) {
      await app.follow(EDIT_APPLE);
      await app.fill("Store", store);
      await app.press("Save changes");
      await planPage(app, store);
    }
  });

  // Pressing the button in it cleared the first plan's payments, not this one's.
  test("the next plan's form opens without \"Clear payment history?\"", async ({ app }) => {
    await app.follow("/plans");
    await app.follow(APPLE);
    await app.follow(EDIT_APPLE);
    await app.fill("Months", "10");
    await app.press("Save changes");
    await app.dialog("Clear payment history?");
    await app.press("Clear and save");
    await app.at(APPLE);
    await app.follow("/plans");
    await app.follow(ZARA);
    await app.follow(EDIT_ZARA);
    expect(await app.dialogs()).toEqual([]);
  });

  test("the labels on the phone's + form belong to it, not to a form on a page left behind", async ({
    phone,
  }) => {
    await phone.follow("/plans");
    await phone.follow(APPLE);
    await phone.follow(EDIT_APPLE);
    await phone.follow(APPLE);
    await phone.press("Add a plan");
    await phone.dialog("Add a plan");
    expect(await phone.value("Store")).toBe("");
  });
});

describe("loans, cards and bills", () => {
  test("a card opens without a deleted loan's dialog", async ({ app }) => {
    await app.follow("/loans");
    await app.follow(HONDA);
    await deleteThis(app, "loan", "Honda Civic");
    await app.follow(CARD);
    expect(await app.dialogs()).toEqual([]);
  });

  test("a loan opens without a deleted card's dialog", async ({ app }) => {
    await app.follow("/loans");
    await app.follow(CARD);
    await deleteThis(app, "card", "Everyday card");
    await app.follow(HONDA);
    expect(await app.dialogs()).toEqual([]);
  });

  test("Back to a loan that was deleted says it's gone", async ({ app }) => {
    await app.follow("/loans");
    await app.follow(HONDA);
    await app.follow("/loans");
    await app.follow(HONDA);
    await deleteThis(app, "loan", "Honda Civic");
    await app.run(() => history.go(-2));
    await app.until("a page that says it's gone", () =>
      document.querySelector("main")?.innerText.includes("Loan not found"),
    );
  });

  test("a half-typed edit isn't open on the next loan", async ({ app }) => {
    await app.follow("/loans");
    await app.follow(HONDA);
    await app.press("Edit loan");
    await app.dialog("Edit Honda Civic");
    await app.fill("Name", "Half typed");
    await app.back("/loans");
    await app.follow(STUDENT);
    expect(await app.dialogs()).toEqual([]);
  });

  test("years opened in one loan's schedule are closed in the next", async ({ app }) => {
    const openYears = () => window.look.shown("#main [aria-expanded=true]").length;
    await app.follow("/loans");
    await app.follow(HONDA);
    await app.run(() => {
      for (const year of window.look.shown<HTMLElement>("#main [aria-expanded=false]")) year.click();
    });
    expect(await app.run(openYears)).toBeGreaterThan(1);
    await app.follow("/loans");
    await app.follow(STUDENT);
    expect(await app.run(openYears)).toBe(0);
  });

  for (const [name, button, title] of [
    ["a new loan", "Add a loan or card", "Add a loan or card"],
    ["a bill", "Edit Electric", "Edit Electric"],
  ]) {
    test(`${name} left half typed is closed when Loans is opened again`, async ({ app }) => {
      await app.follow("/loans");
      await app.press(button);
      await app.dialog(title);
      await app.fill("Name", "Half typed");
      await app.back("/");
      await app.follow("/loans");
      expect(await app.dialogs()).toEqual([]);
    });
  }

  test("the labels on a loan's form belong to it, not to a sheet left behind", async ({ app }) => {
    await app.follow("/loans");
    await app.press("Add a loan or card");
    await app.dialog("Add a loan or card");
    await app.back("/");
    await app.follow(HONDA);
    await app.press("Edit loan");
    await app.dialog("Edit Honda Civic");
    expect(await app.value("Name")).toBe("Honda Civic");
  });

  test("Add a loan works from the palette a second time", async ({ app }) => {
    await app.choose("Add a loan");
    await app.dialog("Add a loan or card");
    await app.closeSheet();
    await app.follow("/");
    await app.choose("Add a loan");
    await app.dialog("Add a loan or card");
  });
});

describe("subscriptions", () => {
  for (const [name, button, title, field] of [
    ["an edit", "Edit Netflix", "Edit Netflix", "Price"],
    ["a price change", "Log price change: Netflix", "Log a price change", "New price"],
  ]) {
    test(`${name} left half typed is closed when Subscriptions is opened again`, async ({
      app,
    }) => {
      await app.follow("/subscriptions");
      await app.press(button);
      await app.dialog(title);
      await app.fill(field, "99");
      await app.back("/");
      await app.follow("/subscriptions");
      expect(await app.dialogs()).toEqual([]);
    });
  }

  test("Add subscription works from the palette a second time", async ({ app }) => {
    await app.choose("Add subscription");
    await app.dialog("Add a subscription");
    await app.closeSheet();
    await app.follow("/");
    await app.choose("Add subscription");
    await app.dialog("Add a subscription");
  });
});

describe("the dashboard, the calendar and the paycheck page", () => {
  test("payment options left open are closed when the dashboard is opened again", async ({
    phone,
  }) => {
    await phone.follow("/plans");
    await phone.follow("/");
    await phone.press("More options: Nike");
    await phone.dialog("Nike");
    await phone.back("/plans");
    await phone.follow("/");
    expect(await phone.dialogs()).toEqual([]);
  });

  test("a day left open is closed when the calendar is opened again", async ({ app }) => {
    await app.follow("/calendar");
    await app.run(() =>
      window.look.shown<HTMLElement>("button[data-date][aria-haspopup=dialog]")[0].click(),
    );
    await app.until("the day's payments", () => window.look.dialogs().length);
    await app.back("/");
    await app.follow("/calendar");
    expect(await app.dialogs()).toEqual([]);
  });

  test("a half-typed pay schedule is put away when Paycheck is opened again", async ({ app }) => {
    await app.follow("/paycheck");
    await app.press("Edit pay schedule");
    await app.fill("Take-home pay per paycheck", "9999");
    await app.follow("/plans");
    await app.follow("/paycheck");
    expect(await app.value("Take-home pay per paycheck")).toBeNull();
    await app.press("Edit pay schedule");
    expect(await app.value("Take-home pay per paycheck")).not.toContain("9999");
  });
});

describe("importing a statement", () => {
  test("a finding's form left open is closed when the page is opened again", async ({ app }) => {
    await app.follow("/import");
    await app.press("Try with a sample statement");
    await app.press("Add to Subscriptions");
    await app.dialog("Add a subscription");
    await app.back("/");
    await app.follow("/import");
    expect(await app.dialogs()).toEqual([]);
    // What it found is still there.
    await app.press("Add to Subscriptions");
    await app.dialog("Add a subscription");
  });
});

describe("Back", () => {
  test("from an open sheet leaves the keyboard shortcuts working", async ({ app }) => {
    await app.follow("/subscriptions");
    await app.press("Add subscription");
    await app.dialog("Add a subscription");
    await app.back("/");
    await app.key("n");
    await app.at("/plans/new");
  });

  test("returns to a half-typed plan", async ({ app }) => {
    await app.press("Add plan");
    await app.at("/plans/new");
    await app.fill("Store", "Half typed");
    await app.follow("/plans");
    await app.back("/plans/new");
    expect(await app.value("Store")).toBe("Half typed");
  });

  test("returns to a half-typed extra payment", async ({ app }) => {
    await app.follow("/plans");
    await app.follow(APPLE);
    await app.fill("Amount", "12.34");
    await app.follow("/plans");
    await app.back(APPLE);
    expect(await app.value("Amount")).toBe("12.34");
  });

  test("returns to where the page was scrolled", async ({ phone }) => {
    await phone.follow("/plans");
    await phone.follow(APPLE);
    await phone.run(() => window.scrollTo(0, 700));
    await phone.follow(EDIT_APPLE);
    await phone.back(APPLE);
    await phone.until("the scroll position", () => Math.abs(window.scrollY - 700) < 2);
  });
});
