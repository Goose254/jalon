import { defineConfig, devices } from '@playwright/test'

// Un port propre aux essais : jamais celui du serveur de développement, qu'un serveur déjà lancé ferait réutiliser.
const webPort: number = Number(process.env['E2E_WEB_PORT'] ?? process.env['WEB_PORT'] ?? 5190)
const baseURL: string = `http://localhost:${webPort}`
// Le proxy du serveur vise un port où rien n'écoute : la suite ne parle jamais à une vraie API.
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
    // Un navigateur réglé en français : la langue du navigateur ne départage qu'en dernier recours.
    locale: 'fr-FR',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Le build des essais (`--mode e2e`) est servi par `vite preview` : aucune page n'est compilée à la première visite,
  // donc aucun délai ne dépend de la charge de la machine. Ce mode seul garde la co-édition simulée.
  webServer: {
    command: 'pnpm build:e2e && pnpm preview:e2e',
    env: { API_PORT: deadApiPort, WEB_PORT: String(webPort) },
    url: baseURL,
    reuseExistingServer: !process.env['CI'],
    timeout: 240_000,
  },
})
