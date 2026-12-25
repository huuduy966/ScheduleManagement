import { defineConfig } from '@playwright/test'

const baseURL = 'http://localhost:5175'
export default defineConfig({
  testDir: 'e2e/live',
  workers: 1,
  timeout: 90000,
  expect: { timeout: 15000 },
  reporter: 'list',
  use: {
    baseURL,
    channel:
      process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --port 5175',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      VITE_DATA_SOURCE: 'api',
      VITE_API_BASE_URL: process.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api',
    },
  },
})
