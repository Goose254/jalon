import { mockAccountApi, type AccountApi } from '@tests/e2e/support/accountApi'
import { expect, test } from '@tests/e2e/support/test'

const PAGE: string = '/compte/preferences'

test.describe('préférences du compte', () => {
  test("part de l'instance, montre la langue en ligne fixe, enregistre fuseau, format et page de départ", async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    await expect(page.getByLabel('Fuseau horaire')).toHaveValue('')
    await expect(page.getByLabel('Format de date')).toHaveValue('')
    await expect(page.getByLabel('Page de départ')).toHaveValue('projects')
    await expect(page.getByText('Français', { exact: true })).toBeVisible()
    await expect(page.getByRole('combobox', { name: /Langue/ })).toHaveCount(0)

    await page.getByLabel('Fuseau horaire').selectOption('Asia/Tokyo')
    await expect(page.getByText('Préférences enregistrées.')).toBeVisible()
    await page.getByLabel('Format de date').selectOption('short')
    await page.getByLabel('Page de départ').selectOption('my_tickets')

    await expect
      .poll(() => api.sent['PATCH /account/preferences'])
      .toEqual([{ timeZone: 'Asia/Tokyo' }, { dateFormat: 'short' }, { startPage: 'my_tickets' }])
    await page.reload()
    await expect(page.getByLabel('Fuseau horaire')).toHaveValue('Asia/Tokyo')
    await expect(page.getByLabel('Page de départ')).toHaveValue('my_tickets')
  })

  test('le thème se choisit, change aussitôt la page et est enregistré sur le compte', async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    await page.getByLabel('Thème').selectOption('dark')

    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'dark')
    await expect.poll(() => api.sent['PATCH /account/preferences']).toEqual([{ theme: 'dark' }])
  })

  test("le thème du compte s'applique à l'ouverture, sur un navigateur sans choix local", async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    api.display['theme'] = 'dark'
    await page.goto(PAGE)

    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'dark')
    await expect(page.getByLabel('Thème')).toHaveValue('dark')
  })

  test('le menu de la barre du haut enregistre aussi le thème sur le compte', async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto('/compte/profil')

    await page.getByRole('button', { name: /Camille Laurent/ }).click()
    await page.getByRole('menuitemradio', { name: 'Sombre' }).click()

    await expect(page.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'dark')
    await expect.poll(() => api.sent['PATCH /account/preferences']).toEqual([{ theme: 'dark' }])
  })
})
