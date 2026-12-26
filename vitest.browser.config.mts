import { defineConfig } from "vitest/config";

/*
 * The browser tests: the built app, in the installed Chrome.
 *
 *   npm run build && npm run test:browser
 *
 * They serve the build themselves. To test a copy that's already running:
 *
 *   BASE_URL=http://localhost:3000 npm run test:browser
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["e2e/**/*.test.ts"],
    globalSetup: "./e2e/support/setup.ts",
    // Each test has a browser profile of its own, so four can run at once. More
    // than that and a page can take seconds to change.
    fileParallelism: false,
    sequence: { concurrent: true },
    maxConcurrency: 4,
    testTimeout: 45_000,
    hookTimeout: 45_000,
  },
});
