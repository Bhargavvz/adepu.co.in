import { defineConfig, devices } from '@playwright/test'

const ci = Boolean(process.env.CI)

// Runs against a production build: pnpm build:local first.
export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: ci,
  // Every test signs in to the same emulators, and signing out ends a person's sessions everywhere.
  workers: 1,
  retries: ci ? 1 : 0,
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://127.0.0.1:4321', trace: 'retain-on-failure' },
  projects: [
    { name: 'phone', use: { ...devices['Galaxy S9+'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'pnpm start:local',
    url: 'http://127.0.0.1:4321/api/health',
    reuseExistingServer: !ci,
  },
})
