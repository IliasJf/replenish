// Browser tests of the Fiori app against the real CAP server.
// Locally, CHROME_PATH can point at an installed Chrome; in CI, Playwright's own Chromium is installed.
const { defineConfig } = require('@playwright/test')

module.exports = defineConfig({
  testDir: 'test/e2e',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4004',
    viewport: { width: 1440, height: 900 },
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: {
    command: 'npx cds-serve',
    url: 'http://localhost:4004/replenish/index.html',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
