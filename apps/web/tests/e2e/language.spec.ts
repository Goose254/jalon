import type { Page, Response } from '@playwright/test'

import { mockAccountApi, type AccountApi } from '@tests/e2e/support/accountApi'
import { mockAuthApi } from '@tests/e2e/support/authApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { ME_ID } from '@tests/e2e/support/projectsData'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

const MONTH: RegExp =
  /January|February|March|April|May|June|July|August|September|October|November|December/

/** Texte propre au fichier anglais de `common` : sa présence dans un script prouve que ce fichier est chargé. */
const ENGLISH_MARKER: string = 'Main navigation'

/** Retient les scripts servis qui portent les textes anglais. */
const watchEnglishChunks = (page: Page): string[] => {
  const english: string[] = []
  page.on('response', (response: Response): void => {
    if (response.url().endsWith('.js')) {
      void response
        .text()
        .then((body: string): void => {
          if (body.includes(ENGLISH_MARKER)) {
            english.push(response.url())
          }
        })
        .catch((): void => {})
    }
  })

  return english
}

test.describe("langue de l'interface", () => {
  test("une personne qui a choisi l'anglais voit la coque, le projet et le ticket en anglais", async ({
    page,
  }) => {
    await installTicketScreens(page)
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          id: ME_ID,
          email: 'ada.admin@example.com',
          displayName: 'Ada Admin',
          isInstanceAdmin: false,
          signInMethod: 'local',
          instancePermissions: ['instance.projects.create'],
          preferences: { language: 'en', startPage: 'projects' },
        },
      }),
    )
    const english: string[] = watchEnglishChunks(page)

    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets/2`)

    await expect(
      page.getByRole('button', { name: 'Edit the title: Page de connexion' }),
    ).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(
      page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name: 'Projects' }),
    ).toBeVisible()
    await expect.poll(() => english.length).toBeGreaterThan(0)
    // La préférence est gardée sur le navigateur : la visite suivante s'ouvre en anglais.
    expect(await page.evaluate(() => window.localStorage.getItem('jalon-language'))).toBe('en')
  })

  test('la page du compte est en anglais, dates comprises', async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    api.display['language'] = 'en'
    await page.goto('/compte/preferences')

    await expect(page.getByLabel('Time zone')).toBeVisible()
    await expect(page.getByLabel('Interface language')).toHaveValue('en')
    await expect(page.getByLabel('Date format').locator('option').nth(1)).toHaveText(MONTH)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })

  test("changer la langue du compte s'applique aussitôt, sans rechargement", async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto('/compte/preferences')
    await expect(page.getByLabel('Fuseau horaire')).toBeVisible()
    await page.evaluate(() => {
      ;(window as unknown as Record<string, unknown>)['sameVisit'] = true
    })

    await page.getByLabel("Langue de l'interface").selectOption('en')

    await expect(page.getByLabel('Time zone')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    expect(
      await page.evaluate(() => (window as unknown as Record<string, unknown>)['sameVisit']),
    ).toBe(true)
    await expect.poll(() => api.sent['PATCH /account/preferences']).toEqual([{ language: 'en' }])
  })

  test("le choix des écrans hors connexion s'applique et reste pour la visite suivante", async ({
    page,
  }) => {
    await mockAuthApi(page)
    await page.goto('/connexion')
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible()

    await page.getByRole('radiogroup', { name: 'Langue' }).getByText('English').click()

    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
    await expect(page.getByRole('radio', { name: 'English' })).toBeChecked()
  })

  test('une personne en français ne charge aucun texte anglais', async ({ page }) => {
    const english: string[] = watchEnglishChunks(page)
    await mockAuthApi(page)
    await page.goto('/connexion')
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr')

    await installTicketScreens(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets/2`)
    await expect(
      page.getByRole('button', { name: 'Modifier le titre : Page de connexion' }),
    ).toBeVisible()

    expect(english).toEqual([])
  })
})
