import { defineConfig, devices } from "@playwright/test";

const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const baseURL = process.env.APP_URL ?? `http://localhost:${port}`;
const isCI = process.env.CI === "true" || process.env.CI === "1";

// Share a fixed public cron fixture between the disposable Playwright server and its worker tests.
process.env.CRON_SECRET ||= "isolated-ci-cron-secret-32-characters";

export default defineConfig({
	testDir: "./tests/e2e/specs",
	fullyParallel: true,
	forbidOnly: isCI,
	retries: 0,
	workers: isCI ? 1 : undefined,
	timeout: 30_000,
	expect: {
		timeout: 10_000,
	},
	reporter: isCI
		? [["list"], ["github"], ["junit", { outputFile: "test-results/e2e-junit.xml" }]]
		: [["list"], ["html", { open: "never" }]],
	use: {
		baseURL,
		trace: "retain-on-failure",
		screenshot: "only-on-failure",
		// Video needs Playwright's own ffmpeg, which a run on the installed Chrome (E2E_CHANNEL) may not have.
		video: process.env.E2E_CHANNEL ? "off" : "retain-on-failure",
	},
	projects: [
		{
			name: "chromium",
			// E2E_CHANNEL=chrome runs on the installed Google Chrome when Playwright's own Chromium is not downloaded.
			use: { ...devices["Desktop Chrome"], ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}) },
		},
		// The app journeys on WebKit are opt-in (E2E_WEBKIT=1, then `--project=webkit`): they roughly double the run. The
		// specs that launch "host WebKit" themselves (form-fill) run inside the chromium project either way.
		...(process.env.E2E_WEBKIT === "1" ? [{ name: "webkit", use: { ...devices["Desktop Safari"] } }] : []),
	],
	webServer: {
		// Run node directly: pnpm >=12.6 moves script children into their own process group,
		// so Playwright's group kill misses the server and the job hangs after the tests finish.
		command: "node apps/server/dist/index.mjs",
		url: `${baseURL}/api/health`,
		// `pnpm test:e2e:local` sets E2E_NO_REUSE: its port must be this checkout's server, or the run fails.
		reuseExistingServer: !isCI && process.env.E2E_NO_REUSE !== "1",
		timeout: 120_000,
		env: {
			...process.env,
			APP_URL: baseURL,
			NODE_ENV: "production",
			PORT: String(port),
		},
	},
});
