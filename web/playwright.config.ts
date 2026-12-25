import { defineConfig, devices } from "@playwright/test"

const PORT = 4180

const WEBKIT = { name: "webkit", use: { ...devices["Desktop Safari"] } }

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? "github" : "list",
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: { args: ["--host-resolver-rules=MAP guladrop.test 127.0.0.1"] },
      },
    },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        launchOptions: { firefoxUserPrefs: { "network.dns.localDomains": "guladrop.test" } },
      },
    },
    // Playwright's WebKit has no WebRTC on Windows, and it needs guladrop.test in the hosts file. CI has both.
    ...(process.env.CI ? [WEBKIT] : []),
  ],
  webServer: {
    command: `npm run build && go -C .. run . -addr localhost:${PORT}`,
    port: PORT,
    reuseExistingServer: false,
  },
})
