import { type Page, type Route } from '@playwright/test'

import { mockAuthApi, type AuthApi } from '@tests/e2e/support/authApi'
import { expect, test } from '@tests/e2e/support/test'

const DEEP = '/projets/p1/tickets/12?vue=commentaires#commentaire-3'

/** Adresse, requête et ancre de l'onglet. */
const where = (page: Page): string => {
  const url = new URL(page.url())

  return `${url.pathname}${url.search}${url.hash}`
}

/** Page qui part aussitôt vers `path`, dans le même onglet. */
const redirectTo = (path: string): string =>
  `<script>location.replace(${JSON.stringify(path)})</script>`

/** Le formulaire de connexion déjà affiché : l'adresse, le mot de passe, puis le second facteur demandé. */
const passCredentials = async (page: Page): Promise<void> => {
  await page.getByLabel('Adresse e-mail').fill('camille.laurent@example.com')
  await page.getByLabel('Mot de passe', { exact: true }).fill('un-mot-de-passe-long')
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page.getByRole('heading', { name: 'Seconde vérification' })).toBeVisible()
}

const signInWithCode = async (page: Page): Promise<void> => {
  await passCredentials(page)
  await page.keyboard.type('123456')
}

test.describe('retour à la page quittée après la connexion', () => {
  test("un lien ouvert sans session y ramène après le mot de passe et le code de l'application", async ({
    page,
  }) => {
    await mockAuthApi(page)
    await page.goto(DEEP)
    await expect(page).toHaveURL(/\/connexion$/)

    await signInWithCode(page)

    await expect.poll(() => where(page)).toBe(DEEP)
  })

  test('un lien ouvert sans session y ramène après un code de récupération', async ({ page }) => {
    await mockAuthApi(page)
    await page.goto(DEEP)
    await expect(page).toHaveURL(/\/connexion$/)

    await passCredentials(page)
    await page.getByRole('button', { name: 'Utiliser un code de récupération' }).click()
    await page.getByLabel('Code de récupération').fill('AAAAA-11111')
    await page.getByRole('button', { name: 'Valider' }).click()

    await expect.poll(() => where(page)).toBe(DEEP)
  })

  test('une session qui expire pendant la lecture ramène à la même page', async ({ page }) => {
    const api: AuthApi = await mockAuthApi(page)
    api.sessionOpen = true
    let expired = false
    await page.route('**/api/projects/p1', async (route: Route): Promise<void> => {
      if (!expired) {
        expired = true
        api.sessionOpen = false
        await route.fulfill({ status: 401, contentType: 'application/json', body: '{}' })

        return
      }
      await route.fallback()
    })
    await page.goto('/projets/p1/tableau?filtre=moi')

    await expect(page).toHaveURL(/\/connexion$/)
    await signInWithCode(page)

    await expect.poll(() => where(page)).toBe('/projets/p1/tableau?filtre=moi')
  })

  test("le retour du fournisseur d'identité dans le même onglet ramène au lien ouvert", async ({
    page,
  }) => {
    const api: AuthApi = await mockAuthApi(page, { gitlab: true })
    // Le fournisseur et le serveur redirigent par des pages qui changent d'adresse : une redirection HTTP échapperait
    // aux faux serveurs du test.
    await page.route('**/api/auth/oidc/start', (route: Route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: redirectTo('/api/auth/oidc/callback?code=x'),
      }),
    )
    await page.route('**/api/auth/oidc/callback?code=x', (route: Route) => {
      api.sessionOpen = true

      return route.fulfill({ status: 200, contentType: 'text/html', body: redirectTo('/') })
    })
    await page.goto(DEEP)
    await expect(page).toHaveURL(/\/connexion$/)
    const started = page.waitForRequest('**/api/auth/oidc/start')

    await page.getByRole('button', { name: 'Continuer avec GitLab' }).click()

    await expect.poll(() => where(page)).toBe(DEEP)
    // La page à reprendre reste dans l'onglet : ni le serveur ni le fournisseur ne la voient.
    expect((await started).url()).not.toContain('projets')
  })

  test('une sortie volontaire puis une connexion ouvrent la page de départ', async ({ page }) => {
    const api: AuthApi = await mockAuthApi(page)
    api.sessionOpen = true
    await page.route('**/api/auth/logout', (route: Route) => {
      api.sessionOpen = false

      return route.fulfill({ status: 204 })
    })
    await page.goto('/mes-tickets')
    await page.evaluate(() =>
      sessionStorage.setItem(
        'jalon.returnTo',
        JSON.stringify({ path: '/projets/p1/tableau', userId: 'u1', at: Date.now() }),
      ),
    )

    await page.getByRole('button', { name: 'Camille Laurent' }).click()
    await page.getByRole('menuitem', { name: 'Se déconnecter' }).click()
    await expect(page).toHaveURL(/\/connexion$/)
    await signInWithCode(page)

    await expect(page).toHaveURL(/\/projets$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Projets' })).toBeVisible()
  })

  for (const forged of ['//evil.example/x', 'https://evil.example', '/\\evil.example']) {
    test(`une valeur forgée (${forged}) est ignorée`, async ({ page }) => {
      await mockAuthApi(page)
      await page.goto('/connexion')
      await page.evaluate(
        (path: string) =>
          sessionStorage.setItem(
            'jalon.returnTo',
            JSON.stringify({ path, userId: null, at: Date.now() }),
          ),
        forged,
      )

      await signInWithCode(page)

      await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/projets$/)
      expect(await page.evaluate(() => sessionStorage.getItem('jalon.returnTo'))).toBeNull()
    })
  }
})
