import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { join } from "node:path";
import type { TestProject } from "vitest/node";
import { launchChrome, sleep } from "../../scripts/chrome.mjs";

declare module "vitest" {
  export interface ProvidedContext {
    /** Where the app is being served. */
    base: string;
    /** The address the tests' Chrome takes commands at. */
    chrome: string;
  }
}

/** One Chrome and one copy of the app for all the browser tests. */
export default async function setup(project: TestProject) {
  const running = process.env.BASE_URL?.replace(/\/$/, "");
  const app = running ? { base: running, stop() {} } : await serveBuild();
  try {
    const chrome = await launchChrome();
    project.provide("base", app.base);
    project.provide("chrome", chrome.url);
    return async () => {
      await chrome.close();
      app.stop();
    };
  } catch (err) {
    app.stop();
    throw err;
  }
}

async function serveBuild() {
  const root = join(import.meta.dirname, "../..");
  if (!existsSync(join(root, ".next/BUILD_ID"))) {
    throw new Error("There's no build to test. Run npm run build first.");
  }
  const port = await freePort();
  const base = `http://localhost:${port}`;
  const next = join(root, "node_modules/next/dist/bin/next");
  const server = spawn(process.execPath, [next, "start", "-p", String(port)], {
    cwd: root,
    stdio: "ignore",
  });
  for (let i = 0; i < 100 && server.exitCode === null; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) {
      return { base, stop: () => void server.kill() };
    }
    await sleep(100);
  }
  server.kill();
  throw new Error("The build didn't start. Does npm start work?");
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer().once("error", reject);
    probe.listen(0, () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}
