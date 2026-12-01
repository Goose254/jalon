import { type Page } from '@playwright/test'

import { mockAuthApi, type AuthApi } from '@tests/e2e/support/authApi'
import { expect, test } from '@tests/e2e/support/test'

const submitCredentials = async (page: Page): Promise<void> => {
  await page.goto('/connexion')
  await page.getByLabel('Adresse e-mail').fill('camille.laurent@example.com')
  await page.getByLabel('Mot de passe', { exact: true }).fill('un-mot-de-passe-long')
  await page.getByRole('button', { name: 'Se connecter' }).click()
}

// Attend l'écran du second facteur avant toute frappe : sinon les chiffres tombent dans le champ précédent.
const signIn = async (page: Page): Promise<void> => {
  await submitCredentials(page)
  await expect(page.getByRole('heading', { name: 'Seconde vérification' })).toBeVisible()
}

test.describe('connexion', () => {
  test('GitLab en action principale, quand le serveur le propose', async ({ page }) => {
    await mockAuthApi(page, { gitlab: true })
    await page.goto('/connexion')

    await expect(page.getByRole('button', { name: 'Continuer avec GitLab' })).toBeVisible()
    await expect(page.getByText('ou avec une adresse e-mail')).toBeVisible()
  })

  test('GitLab disparaît quand la route des méthodes est absente', async ({ page }) => {
    await mockAuthApi(page, { gitlab: null })
    await page.goto('/connexion')

    await expect(page.getByLabel('Adresse e-mail')).toBeFocused()
    await expect(page.getByRole('button', { name: 'Continuer avec GitLab' })).toHaveCount(0)
  })

  test('Continuer avec GitLab part vers le fournisseur par une navigation', async ({ page }) => {
    await mockAuthApi(page, { gitlab: true })
    await page.goto('/connexion')
    const started = page.waitForRequest((request) => request.url().includes('/api/auth/oidc/start'))
    await page.route('**/api/auth/oidc/start', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<p>fournisseur</p>' }),
    )

    await page.getByRole('button', { name: 'Continuer avec GitLab' }).click()

    expect((await started).isNavigationRequest()).toBe(true)
  })

  test("avec un code de l'application", async ({ page }) => {
    const api: AuthApi = await mockAuthApi(page)
    await signIn(page)

    await expect(page.getByRole('heading', { name: 'Seconde vérification' })).toBeVisible()
    await page.keyboard.type('123456')

    await expect(page).toHaveURL(/\/projets$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Projets' })).toBeVisible()
    expect(api.sent['POST /login/totp']).toEqual([{ code: '123456' }])
  })

  test('avec un code de récupération', async ({ page }) => {
    const api: AuthApi = await mockAuthApi(page)
    await signIn(page)
    await page.getByRole('button', { name: 'Utiliser un code de récupération' }).click()

    await page.getByLabel('Code de récupération').fill('AAAAA-11111')
    await page.getByRole('button', { name: 'Valider' }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Projets' })).toBeVisible()
    expect(api.sent['POST /login/recovery']).toEqual([{ code: 'aaaaa-11111' }])
  })

  test('mot de passe erroné : une phrase unique, sans quitter la page', async ({ page }) => {
    await mockAuthApi(page, { loginStatus: 401 })
    await submitCredentials(page)

    await expect(page.getByRole('alert')).toHaveText('Adresse e-mail ou mot de passe incorrect.')
    await expect(page).toHaveURL(/\/connexion$/)
    await expect(page.getByLabel('Mot de passe', { exact: true })).toBeFocused()
  })

  test('état en attente expiré : retour au mot de passe avec un message', async ({ page }) => {
    await mockAuthApi(page, { secondFactorStatus: 401, pendingExpired: true })
    await signIn(page)
    await page.keyboard.type('123456')

    await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
    await expect(page.getByRole('status')).toContainText('Votre connexion a expiré.')
    await expect(page).toHaveURL(/\/connexion$/)
  })

  test('code incorrect : reste sur la page avec les cases vides', async ({ page }) => {
    await mockAuthApi(page, { secondFactorStatus: 401 })
    await signIn(page)
    await page.keyboard.type('123456')

    await expect(page.getByRole('alert')).toContainText('Code incorrect.')
    await expect(page.getByRole('textbox', { name: 'Chiffre' }).first()).toHaveValue('')
  })

  test('la page « Demande envoyée » est neutre', async ({ page }) => {
    await mockAuthApi(page, { gitlab: true })
    await page.goto('/connexion?sso=demande')

    await expect(page.getByRole('heading', { name: 'Demande envoyée' })).toBeVisible()
    await page.getByRole('button', { name: 'Retour à la connexion' }).click()
    await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
  })

  test('la demande envoyée porte la même phrase pour tout le monde sur les comptes existants', async ({
    page,
  }) => {
    await mockAuthApi(page, { gitlab: true })
    await page.goto('/connexion?sso=demande')

    await expect(page.getByRole('status')).toContainText(
      'Si vous avez déjà un compte, connectez-vous avec votre mot de passe puis associez GitLab depuis Compte > Sécurité.',
    )
  })

  for (const [value, title] of [
    ['indisponible', 'Connexion impossible pour le moment'],
    ['adresse', 'Adresse non confirmée'],
    ['demande-refusee', 'Demande refusée'],
    ['desactive', 'Compte désactivé'],
  ]) {
    test(`le retour ?sso=${value} affiche « ${title} »`, async ({ page }) => {
      await mockAuthApi(page, { gitlab: true })
      await page.goto(`/connexion?sso=${value}`)

      await expect(page.getByRole('heading', { name: title })).toBeVisible()
    })
  }

  test('un retour refusé affiche un échec neutre', async ({ page }) => {
    await mockAuthApi(page, { gitlab: true })
    await page.goto('/connexion?sso=refuse')

    await expect(page.getByRole('heading', { name: 'Connexion impossible' })).toBeVisible()
  })
})
