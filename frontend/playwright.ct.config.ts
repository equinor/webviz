import path from "path";
import { fileURLToPath } from "url";

import { defineConfig, devices } from "@playwright/experimental-ct-react";
import tailwindcssPlugin from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import vitePluginChecker from "vite-plugin-checker";

import aliases from "./aliases.json" with { type: "json" };
import { plotlyWebglContextReleasePlugin } from "./vite-plugin-plotly-webgl-context-release.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
    testDir: "./tests/ct",
    /* The base directory, relative to the config file, for snapshot files created with toMatchSnapshot and toHaveScreenshot. */
    snapshotDir: "./__snapshots__",
    /* Maximum time one test can run for. */
    timeout: 10 * 1000,
    /* Run tests in files in parallel */
    fullyParallel: true,
    /* Fail the build on CI if you accidentally left test.only in the source code. */
    forbidOnly: !!process.env.CI,
    /* Retry on CI only */
    retries: process.env.CI ? 2 : 0,
    /* Opt out of parallel tests on CI. */
    workers: process.env.CI ? 1 : undefined,
    /* Reporter to use. See https://playwright.dev/docs/test-reporters */
    reporter: "html",
    /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
    use: {
        /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
        trace: "on-first-retry",

        /* Port to use for Playwright component endpoint. */
        ctPort: 3100,
        ctViteConfig: {
            plugins: [
                plotlyWebglContextReleasePlugin(),
                react(),
                vitePluginChecker({ typescript: true }),
                tailwindcssPlugin(),
            ],
            resolve: {
                // Same as in vite.config.ts: an array keeps "@api" and "@api/*" apart (as object keys, both become "@api")
                alias: Object.keys(aliases.compilerOptions.paths).map((current) => ({
                    find: current.replace("/*", ""),
                    replacement: path.resolve(
                        __dirname,
                        aliases.compilerOptions.paths[current as keyof typeof aliases.compilerOptions.paths][0].replace(
                            "/*",
                            "",
                        ),
                    ),
                })),
            },
        },
    },

    /* Configure projects for major browsers */
    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
        },
        {
            name: "firefox",
            use: {
                ...devices["Desktop Firefox"],
                // Headless Firefox has no GL implementation on the CI runners, so plotly's
                // scattergl canvases never get a WebGL context and the context-release tests
                // can't run. Under `xvfb-run` (see the CI workflow) a headed Firefox gets a
                // software GL context. Locally the default headless mode is kept.
                headless: !process.env.CI,
            },
        },
        {
            name: "webkit",
            use: { ...devices["Desktop Safari"] },
        },
    ],
});
