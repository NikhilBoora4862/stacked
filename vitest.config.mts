import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Run tests in a US zone with DST so date math that accidentally depends on
// timestamps (rather than calendar dates) fails loudly.
process.env.TZ = "America/Los_Angeles";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts"],
  },
});
