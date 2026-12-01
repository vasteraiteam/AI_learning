import { defineConfig } from '@playwright/test'

const baseURL = process.env.AILO_PREVIEW_URL || 'http://127.0.0.1:4173'
const channel = process.env.AILO_BROWSER_CHANNEL
export default defineConfig({
  testDir: './e2e',
  timeout: 55_000,
  expect: { timeout: 12_000 },
  workers: 3,
  use: { baseURL, channel, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 960 } } },
    { name: 'tablet', use: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  webServer: process.env.AILO_PREVIEW_URL ? undefined : {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL, reuseExistingServer: true, timeout: 30_000,
  },
})