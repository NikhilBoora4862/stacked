/*
 * Drives the installed Chrome over the DevTools protocol, with Node's
 * built-in WebSocket and no dependencies. Shared by check-layout.mjs and the
 * browser tests (e2e/). Set CHROME_PATH to use another browser.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Starts a headless Chrome with an empty profile that's deleted on close. */
export async function launchChrome() {
  const profile = mkdtempSync(join(tmpdir(), "stacked-check-"));
  const proc = spawn(
    CHROME,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-scrollbars",
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let failed;
  proc.once("error", (err) => (failed = err));
  let port;
  for (let i = 0; i < 100 && !port && !failed; i++) {
    try {
      port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
    } catch {
      await sleep(100);
    }
  }
  if (!port) {
    proc.kill();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    throw new Error(`Chrome did not start (${CHROME})`, { cause: failed });
  }
  const { webSocketDebuggerUrl } = await (
    await fetch(`http://127.0.0.1:${port}/json/version`)
  ).json();
  return {
    url: webSocketDebuggerUrl,
    async close() {
      const exited = new Promise((r) => proc.once("exit", r));
      proc.kill();
      await exited;
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}

/** A connection to a running Chrome: send commands, wait for events. */
export function connect(url) {
  const ws = new WebSocket(url);
  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const l of listeners) l(msg);
    }
  };
  // Chrome is gone (or the computer slept): whoever waits for an answer hears so.
  const lost = () => new Error("Lost the connection to Chrome");
  ws.onclose = () => {
    for (const { reject } of pending.values()) reject(lost());
    pending.clear();
  };
  const ready = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(lost());
  });
  return {
    ready,
    send(method, params = {}, sessionId) {
      if (ws.readyState !== WebSocket.OPEN) return Promise.reject(lost());
      const id = nextId++;
      ws.send(JSON.stringify({ id, method, params, sessionId }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    on(method, sessionId, listener) {
      const l = (msg) => {
        if (msg.method === method && msg.sessionId === sessionId) listener(msg.params);
      };
      listeners.add(l);
      return () => listeners.delete(l);
    },
    once(method, sessionId) {
      return new Promise((resolve) => {
        const off = this.on(method, sessionId, (params) => {
          off();
          resolve(params);
        });
      });
    },
    close: () => ws.close(),
  };
}
