import { defineConfig } from '@playwright/test'

const preview = process.env.TEST_BUILD === '1'
const baseURL = preview ? 'http://localhost:4173' : 'http://localhost:5174'
export default defineConfig({
  testDir: 'e2e',
  testIgnore: '**/live/**',
  workers: 1,
  timeout: 60000,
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
    video: process.env.ASTRAL_VIDEO === '1' ? 'on' : 'off',
  },
  webServer: {
    command: preview ? 'npm run preview' : 'npm run dev -- --port 5174',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60000,
  },
})
