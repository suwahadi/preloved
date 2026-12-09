import { defineConfig, devices } from "@playwright/test";
import { urls } from "./support/config";

export default defineConfig({
  testDir: "./tests",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: urls.web,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "flow",
      testMatch: /flow\/.*\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "audit",
      testMatch: /audit\/.*\.spec\.ts$/,
      dependencies: ["flow"],
      timeout: 600_000,
    },
  ],
  webServer: {
    command: "bun support/stack.ts",
    url: `${urls.web}/`,
    reuseExistingServer: true,
    timeout: 600_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
