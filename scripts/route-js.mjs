// First-load JS per route, gzipped, from a finished `npm run build`.
//
// Next 16 no longer prints this table, so this rebuilds it: for each
// prerendered page in .next/server/app it collects every client chunk the
// HTML references (script tags and the inline flight data, which lists the
// chunks hydration needs) and adds up their gzipped sizes. Chunks loaded
// later with next/dynamic aren't referenced there, so they don't count;
// nor does the legacy polyfill chunk (a noModule script modern browsers
// skip).
//
//   npm run report:js            table, largest first
//   npm run report:js -- --max 200   also exit 1 if a route is over 200 KB

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { gzipSync } from "node:zlib";

const root = process.cwd();
const appDir = join(root, ".next/server/app");
const staticDir = join(root, ".next");
const maxArg = process.argv.indexOf("--max");
const max = maxArg > -1 ? Number(process.argv[maxArg + 1]) : null;

function htmlFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...htmlFiles(path));
    else if (name.endsWith(".html") && !name.startsWith("_global-error")) out.push(path);
  }
  return out;
}

const gz = new Map();
function gzipKB(chunk) {
  if (!gz.has(chunk)) {
    const bytes = readFileSync(join(staticDir, chunk.replace(/^\/_next\//, "")));
    gz.set(chunk, gzipSync(bytes).length / 1024);
  }
  return gz.get(chunk);
}

const rows = htmlFiles(appDir).map((file) => {
  const html = readFileSync(file, "utf8");
  const legacy = new Set(
    [...html.matchAll(/<script[^>]*src="([^"]+)"[^>]*noModule[^>]*>/g)].map((m) => m[1]),
  );
  const chunks = new Set(
    [...html.matchAll(/\/_next\/static\/chunks\/[\w\-./]+?\.js/g)]
      .map((m) => m[0])
      .filter((c) => !legacy.has(c)),
  );
  const kb = [...chunks].reduce((sum, c) => sum + gzipKB(c), 0);
  const route =
    "/" +
    relative(appDir, file)
      .replace(/\.html$/, "")
      .replace(/^index$/, "")
      .replace(/^_not-found$/, "(404)");
  return { route, chunks: chunks.size, kb };
});

rows.sort((a, b) => b.kb - a.kb);
const width = Math.max(...rows.map((r) => r.route.length));
console.log(`${"Route".padEnd(width)}  First-load JS (gzip)  Chunks`);
for (const r of rows) {
  const flag = max !== null && r.kb > max ? "  over" : "";
  console.log(`${r.route.padEnd(width)}  ${r.kb.toFixed(1).padStart(8)} KB         ${String(r.chunks).padStart(3)}${flag}`);
}
if (max !== null && rows.some((r) => r.kb > max)) process.exit(1);
