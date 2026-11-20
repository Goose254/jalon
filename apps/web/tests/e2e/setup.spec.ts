import { expect, test } from '@tests/e2e/support/test'

const TOKEN = 'E'.repeat(43)

const notInstalled = async (page: import('@playwright/test').Page): Promise<void> => {
  await page.route('**/api/instance', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ configured: false }),
    }),
  )
}

test.describe('instance non installée', () => {
  test('toute adresse montre la même page neutre, sans lien', async ({ page }) => {
    await notInstalled(page)

    for (const path of ['/', '/connexion', '/projets']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: 'Instance non configurée' })).toBeVisible()
      await expect(page.locator('main a')).toHaveCount(0)
      await expect(page).toHaveURL(new RegExp(`${path === '/' ? '/$' : path}$`))
    }
  })

  test("l'installation sans lien dit seulement comment en obtenir un", async ({ page }) => {
    await notInstalled(page)
    await page.goto('/installation')

    await expect(page.getByRole('heading', { name: "Lien d'installation requis" })).toBeVisible()
    await expect(page.getByText('jalon setup-link')).toBeVisible()
  })

  test("le lien d'installation refusé par le serveur est dit invalide, fragment effacé", async ({
    page,
  }) => {
    await notInstalled(page)
    await page.route('**/api/setup/state', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }),
    )
    await page.goto(`/installation#${TOKEN}`)

    await expect(
      page.getByRole('heading', { name: "Lien d'installation invalide ou expiré" }),
    ).toBeVisible()
    expect(page.url()).not.toContain('#')
  })

  test("les vérifications s'affichent et un échec bloque le départ", async ({ page }) => {
    await notInstalled(page)
    await page.route('**/api/setup/state', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          checks: [
            { id: 'https', status: 'warning' },
            { id: 'encryptionKey', status: 'failure' },
            { id: 'mail', status: 'warning' },
            { id: 'migrations', status: 'ok' },
            { id: 'attachments', status: 'ok' },
          ],
          serverTime: new Date().toISOString(),
          appOrigin: 'http://localhost:5190',
          instance: { name: 'Jalon', timezone: 'Europe/Paris', dateFormat: 'long', saved: false },
          mail: { configured: false, fromEnvironment: false },
          administratorPending: false,
        }),
      }),
    )
    await page.goto(`/installation#${TOKEN}`)

    await expect(page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible()
    await expect(page.getByText('Clé de chiffrement', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Commencer' })).toBeDisabled()
  })
})
