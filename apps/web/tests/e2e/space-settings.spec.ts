import { type Locator, type Page } from '@playwright/test'

import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { READER, SPACE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const nav = (page: Page): Locator =>
  page.getByRole('navigation', { name: "Paramètres de l'espace" })

test.describe("paramètres d'un espace autonome", () => {
  test('la zone ouvre Général, avec les deux sections pour qui gère', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto('/espaces/WIKI/parametres')

    await expect(page).toHaveURL(/\/espaces\/WIKI\/parametres\/general$/)
    await expect(nav(page).getByRole('link', { name: 'Général' })).toBeVisible()
    await expect(nav(page).getByRole('link', { name: 'Membres' })).toBeVisible()
  })

  test('renomme et décrit ; la clé reste en lecture seule', async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto('/espaces/WIKI/parametres/general')

    await expect(page.getByLabel('Clé')).toHaveAttribute('readonly', '')
    await page.getByLabel('Nom', { exact: true }).fill('Guide renommé')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Les réglages sont enregistrés.')).toBeVisible()
    expect(state.sent[`PATCH /spaces/${SPACE_IDS.wiki}`]?.[0]).toMatchObject({
      name: 'Guide renommé',
    })
  })

  test('archive puis restaure, chacun derrière une confirmation', async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto('/espaces/WIKI/parametres/general')

    await page.getByRole('button', { name: "Archiver l'espace" }).click()
    await page
      .getByRole('alertdialog', { name: 'Archiver Guide interne ?' })
      .getByRole('button', { name: 'Archiver' })
      .click()
    await expect.poll(() => state.spaces[0]!.archivedAt).not.toBeNull()
    await expect(page.getByRole('button', { name: "Restaurer l'espace" })).toBeVisible()
    await page.getByRole('button', { name: "Restaurer l'espace" }).click()
    await page
      .getByRole('dialog', { name: 'Restaurer Guide interne ?' })
      .getByRole('button', { name: 'Restaurer' })
      .click()
    await expect.poll(() => state.spaces[0]!.archivedAt).toBeNull()
  })

  test('les membres ont leur rôle ; le dernier administrateur ne part pas', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto('/espaces/WIKI/parametres/membres')

    const table = page.getByRole('table')
    await expect(table.getByText('Ada Admin')).toBeVisible()
    await expect(table.getByText('Équipe design')).toBeVisible()
    await expect(table.getByText('Inactif')).toBeVisible()

    await page.getByRole('button', { name: 'Retirer Ada Admin' }).click()
    const dialog = page.getByRole('alertdialog')
    await dialog.getByRole('button', { name: 'Retirer' }).click()
    await expect(dialog.getByText(/dernier administrateur/i)).toBeVisible()
  })

  test('changer le rôle du dernier administrateur est refusé et expliqué', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto('/espaces/WIKI/parametres/membres')

    await page.getByLabel('Rôle de Ada Admin').selectOption({ label: "Membre de l'espace" })
    await expect(page.getByText(/dernier administrateur/i)).toBeVisible()
  })

  test("un lecteur ne voit que les membres, sans aucune commande d'écriture", async ({ page }) => {
    const state = await installSpacesApi(page)
    state.spaces[0]!.permissions = READER
    await page.goto('/espaces/WIKI/parametres')

    await expect(page).toHaveURL(/\/parametres\/membres$/)
    await expect(nav(page).getByRole('link', { name: 'Général' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Ajouter un membre/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Retirer/ })).toHaveCount(0)
  })

  test('une base de connaissances renvoie aux membres et aux réglages du projet', async ({
    page,
  }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await page.goto('/espaces/ALP/parametres')

    await expect(page.getByText("Base de connaissances d'un projet")).toBeVisible()
    await expect(page.getByText(/sont ceux du projet ALP/)).toBeVisible()
    await page.getByRole('link', { name: 'Ouvrir les membres du projet' }).click()
    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/parametres/membres$`))
  })
})
