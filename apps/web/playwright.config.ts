import { defineConfig, devices } from '@playwright/test'

const webPort: number = Number(process.env['WEB_PORT'] ?? 5180)
const baseURL: string = `http://localhost:${webPort}`
// Le proxy du serveur de développement vise un port où rien n'écoute : la suite ne parle jamais à une vraie API.
const deadApiPort: string = process.env['E2E_API_PORT'] ?? '3199'

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  workers: process.env['CI'] ? 1 : 2,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm dev',
    env: { API_PORT: deadApiPort },
    url: baseURL,
    reuseExistingServer: !process.env['CI'],
    timeout: 60_000,
  },
})
