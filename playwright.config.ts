import { defineConfig, devices } from '@playwright/test';

// Port 4632: the owner uses a server on 4631.
// Headless only, with no channel and no executablePath: a full browser can lock the Windows account.
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4632' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
    { name: 'webkit', use: { ...devices['iPhone 13'] } },
  ],
  webServer: { command: 'npm run build && npm run preview -- --port 4632', url: 'http://127.0.0.1:4632', reuseExistingServer: false },
});
