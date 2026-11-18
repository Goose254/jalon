import { type Locator, type Page } from '@playwright/test'

import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { expect, test } from '@tests/e2e/support/test'

const segment = (page: Page, name: string | RegExp): Locator =>
  page.locator('label', { hasText: name })
const table = (page: Page): Locator => page.getByRole('table', { name: 'Espaces documentaires' })

test.describe('liste des espaces', () => {
  test('« Documents » mène à la liste : bases de connaissances et espaces, archivés derrière un filtre', async ({
    page,
  }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await page.goto('/projets')

    const entry = page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('link', { name: 'Documents' })
    await expect(entry).toBeVisible()
    await expect(entry).not.toContainText('Bientôt')
    await entry.click()

    await expect(page).toHaveURL(/\/espaces$/)
    await expect(table(page).getByText('Guide interne')).toBeVisible()
    await expect(table(page).getByText('Refonte du portail')).toBeVisible()
    await expect(table(page).getByText('Base de connaissances', { exact: true })).toBeVisible()
    await expect(table(page).getByText('Ancien guide')).toHaveCount(0)

    await segment(page, 'Archivés').click()
    await expect(table(page).getByText('Ancien guide')).toBeVisible()
    await expect(table(page).getByText('Guide interne')).toHaveCount(0)

    await segment(page, 'Tous').click()
    await expect(table(page).getByText('Ancien guide')).toBeVisible()
    await expect(table(page).getByText('Guide interne')).toBeVisible()
  })

  test('cherche par nom et dit quand rien ne correspond', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto('/espaces')

    await page.getByRole('searchbox', { name: 'Rechercher un espace' }).fill('portail')
    await expect(table(page).getByText('Refonte du portail')).toBeVisible()
    await expect(table(page).getByText('Guide interne')).toHaveCount(0)

    await page.getByRole('searchbox', { name: 'Rechercher un espace' }).fill('introuvable')
    await expect(
      page.getByText('Aucun espace ne correspond à ce filtre ou à cette recherche.'),
    ).toBeVisible()
  })

  test("« Nouvel espace » n'est offert qu'avec la permission, et explique une clé déjà prise", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    await page.goto('/espaces')

    await page.getByRole('button', { name: 'Nouvel espace' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouvel espace' })
    await dialog.getByLabel('Nom').fill('Wiki')
    await dialog.getByLabel('Clé').fill('WIKI')
    await dialog.getByRole('button', { name: "Créer l'espace" }).click()
    await expect(
      dialog.getByText('Cette clé est déjà utilisée par un projet ou un espace.'),
    ).toBeVisible()

    await dialog.getByLabel('Clé').fill('NEUF')
    await dialog.getByLabel('Nom').fill('Espace neuf')
    await dialog.getByRole('button', { name: "Créer l'espace" }).click()
    await expect(page).toHaveURL(/\/espaces\/NEUF$/)
    expect(state.spaces.some((space) => space.key === 'NEUF')).toBe(true)
  })

  test('sans la permission de créer, aucun bouton', async ({ page }) => {
    await installSpacesApi(page, { instancePermissions: [] })
    await page.goto('/espaces')

    await expect(table(page).getByText('Guide interne')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Nouvel espace' })).toHaveCount(0)
  })

  test("la ligne d'une base de connaissances ouvre les documents du projet", async ({ page }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await page.goto('/espaces')

    await page.getByRole('row', { name: /Refonte du portail/ }).click()
    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/documents$`))
  })

  test('un échec de chargement se réessaie', async ({ page }) => {
    const state = await installSpacesApi(page)
    state.fail['GET /spaces'] = { status: 500, times: 3 }
    await page.goto('/espaces')

    await expect(page.getByText('Chargement impossible.')).toBeVisible()
    await page.getByRole('button', { name: 'Réessayer' }).click()
    await expect(table(page).getByText('Guide interne')).toBeVisible()
  })
})
