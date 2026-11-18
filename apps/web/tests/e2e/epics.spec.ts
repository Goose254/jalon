import { type Page } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens } from '@tests/e2e/support/ticketsApi'

const LIST = `/projets/${PROJECT_IDS.alpha}/epics`

const open = async (page: Page, path: string = LIST) => {
  const state = await installPlanningScreens(page)
  await page.goto(path)

  return state
}

test.describe('liste des epics', () => {
  test("dit l'avancement en mots et en chiffres, par catégorie et en points", async ({ page }) => {
    await open(page)

    const table = page.getByRole('table', { name: 'Epics du projet' })
    const row = table.getByRole('row').filter({ hasText: 'ALP-1' })
    await expect(row.getByText("Refonte de l'accueil")).toBeVisible()
    await expect(row.getByText('En cours', { exact: true })).toBeVisible()
    await expect(row.getByText('Sam Durand')).toBeVisible()
    await expect(row.getByText('Du 5 oct. 2026 au 18 déc. 2026')).toBeVisible()
    await expect(row.getByText('1 ticket enfant terminé sur 4')).toBeVisible()
    await expect(row.getByText('Terminés : 1, en cours : 1, à faire : 2')).toBeVisible()
    await expect(row.getByText('3 points terminés sur 16')).toBeVisible()
    await expect(row.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
    await expect(row.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '4')

    const bare = table.getByRole('row').filter({ hasText: 'ALP-21' })
    await expect(bare.getByText('Non datés')).toBeVisible()
    await expect(bare.getByText('Aucun ticket enfant')).toBeVisible()
    await expect(
      table.getByRole('row').filter({ hasText: 'ALP-20' }).getByText('Échéance le 29 janv. 2027'),
    ).toBeVisible()
  })

  test("une ligne ouvre le ticket de l'epic", async ({ page }) => {
    await open(page)

    await page
      .getByRole('table', { name: 'Epics du projet' })
      .getByRole('row')
      .filter({ hasText: 'ALP-1' })
      .click()

    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets/1$`))
  })

  test('signale un début après l échéance sur la ligne', async ({ page }) => {
    const { releases } = await installPlanningScreens(page)
    releases.epics[0]!.startDate = '2026-12-30'
    releases.epics[0]!.dueDate = '2026-12-01'
    await page.goto(LIST)

    await expect(
      page.getByRole('row').filter({ hasText: 'ALP-1' }).getByText("Le début est après l'échéance"),
    ).toBeVisible()
  })

  test('sans epic : un état vide', async ({ page }) => {
    const { releases } = await installPlanningScreens(page)
    releases.epics = []
    await page.goto(LIST)

    await expect(page.getByRole('heading', { name: 'Aucun epic' })).toBeVisible()
  })

  test('un échec du serveur propose de réessayer', async ({ page }) => {
    await installPlanningScreens(page)
    let failing = true
    await page.route(`**/api/projects/${PROJECT_IDS.alpha}/epics`, (route) =>
      failing
        ? route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ statusCode: 500, message: 'Erreur' }),
          })
        : route.fallback(),
    )
    await page.goto(LIST)

    const retry = page.getByRole('button', { name: 'Réessayer' })
    await expect(retry).toBeVisible({ timeout: 15_000 })
    failing = false
    await retry.click()
    await expect(page.getByRole('table', { name: 'Epics du projet' })).toBeVisible()
  })
})

test.describe("tickets de l'epic", () => {
  test('liste les enfants avec leur statut et leurs points, et renvoie vers la liste filtrée', async ({
    page,
  }) => {
    const { tickets } = await open(page, `/projets/${PROJECT_IDS.alpha}/tickets/1`)
    tickets.issues[1]!.points = 3

    const section = page.getByRole('region', { name: "Tickets de l'epic" })
    await expect(section).toBeVisible()
    const row = section.getByRole('row').filter({ hasText: 'ALP-2' })
    await expect(row.getByText('Page de connexion')).toBeVisible()
    await expect(row.getByText('En cours', { exact: true })).toBeVisible()
    await expect(row.getByLabel('3 points')).toBeVisible()

    await section.getByRole('link', { name: 'Voir ces tickets dans la liste' }).click()
    await expect(page).toHaveURL(new RegExp(`/tickets\\?parent=`))
    await expect(
      page.getByRole('group', { name: 'Filtres actifs' }).getByText(/Epic/),
    ).toBeVisible()
    await expect(
      page.getByRole('table', { name: 'Tickets du projet' }).locator('tbody tr'),
    ).toHaveCount(1)
  })

  test("un ticket qui n'est pas un epic n'a pas cette section", async ({ page }) => {
    await open(page, `/projets/${PROJECT_IDS.alpha}/tickets/3`)

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('region', { name: "Tickets de l'epic" })).toHaveCount(0)
  })

  test('un epic sans enfant le dit', async ({ page }) => {
    const { tickets } = await open(page, `/projets/${PROJECT_IDS.alpha}/tickets/1`)
    tickets.issues[1]!.parent = null
    await page.reload()

    await expect(page.getByText("Cet epic n'a pas encore de ticket enfant.")).toBeVisible()
  })
})
