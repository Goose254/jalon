import type { Page } from '@playwright/test'

import { installOverviewApi } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

const OVERVIEW = `/projets/${PROJECT_IDS.alpha}/apercu`

test.use({ viewport: { width: 1280, height: 720 } })

/** Une carte de la page : sa section, retrouvée par le titre qu'elle porte. */
const section = (page: Page, title: string | RegExp) =>
  page.locator('section').filter({
    has: page.getByRole('heading', { level: 2, name: title, exact: typeof title === 'string' }),
  })

test.describe("flux d'activité", () => {
  test('raconte les événements du plus récent au plus ancien, avec le détail de chaque genre', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await page.goto(OVERVIEW)

    const feed = section(page, 'Activité')
    const rows = feed.getByRole('listitem')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(0)).toContainText('Sam Support a fait passer ALP-1 Maquette du portail')
    await expect(rows.nth(0)).toContainText('de « À faire » à « En cours »')
    await expect(rows.nth(1)).toContainText('a commenté ALP-3 Documentation')
    await expect(rows.nth(1)).toContainText('Je regarde ça demain matin.')
    await expect(rows.nth(2)).toContainText('Sprint démarré : Sprint 7')
  })

  test('« Voir plus » charge la page suivante par curseur, sans doublon', async ({ page }) => {
    await installTicketScreens(page)
    const api = await installOverviewApi(page)
    await page.goto(OVERVIEW)
    const feed = section(page, 'Activité')
    await expect(feed.getByRole('listitem')).toHaveCount(3)

    await feed.getByRole('button', { name: 'Voir plus' }).click()

    await expect(feed.getByRole('listitem')).toHaveCount(6)
    await expect(feed.getByRole('button', { name: 'Voir plus' })).toHaveCount(0)
    await expect(feed.getByRole('listitem').nth(3)).toContainText('a créé la page')
    await expect(feed.getByRole('listitem').nth(4)).toContainText('Version livrée : 1.0')
    expect(api.seen.some((entry) => entry.includes('cursor=3'))).toBe(true)
  })

  test('filtre par genre : la requête porte le genre et la liste se resserre', async ({ page }) => {
    await installTicketScreens(page)
    const api = await installOverviewApi(page)
    await page.goto(OVERVIEW)
    const feed = section(page, 'Activité')
    await expect(feed.getByRole('listitem')).toHaveCount(3)

    await feed.getByLabel('Genre').selectOption('comment_added')

    await expect(feed.getByRole('listitem')).toHaveCount(1)
    await expect(feed.getByRole('listitem')).toContainText('a commenté')
    expect(api.seen.some((entry) => entry.includes('kind=comment_added'))).toBe(true)
  })

  test('un filtre sans résultat le dit', async ({ page }) => {
    await installTicketScreens(page)
    await installOverviewApi(page, { feed: [] })
    await page.goto(OVERVIEW)

    await expect(page.getByText("Rien ne s'est encore passé ici.")).toBeVisible()
  })

  test("la page d'accueil montre le flux de tous les projets, avec la clé de chaque projet", async ({
    page,
  }) => {
    await installTicketScreens(page)
    const api = await installOverviewApi(page)
    await page.goto('/accueil')

    const feed = section(page, 'Activité de mes projets')
    await expect(feed.getByRole('listitem').first()).toContainText('ALP')
    expect(api.seen.some((entry) => entry.startsWith('GET /activity'))).toBe(true)
  })
})
