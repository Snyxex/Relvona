import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT || 3000);
const baseURL = process.env.E2E_BASE_URL || `http://127.0.0.1:${port}`;

const profiles = [
  { name: "chromium", device: "Desktop Chrome" },
  { name: "firefox", device: "Desktop Firefox" },
  { name: "webkit", device: "Desktop Safari" },
  { name: "mobile-chrome", device: "Pixel 7" },
  { name: "tablet", device: "iPad (gen 7)" },
];

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [
    ["list"],
    ["junit", { outputFile: "../../artifacts/playwright-junit.xml" }],
  ],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: profiles.map(({ name, device }) => ({
    name,
    use: { ...devices[device], baseURL },
  })),
  webServer: process.env.E2E_SKIP_WEBSERVER
    ? undefined
    : {
        command: "node scripts/start-standalone-e2e.mjs",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
        env: {
          NODE_ENV: "production",
          E2E_PORT: String(port),
          NEXT_PUBLIC_API_URL:
            process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8080/api/v1",
          INTERNAL_API_URL:
            process.env.INTERNAL_API_URL || "http://127.0.0.1:8080/api/v1",
        },
      },
});
