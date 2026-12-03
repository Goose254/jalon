import type { Page, Route } from '@playwright/test'

import { installOverviewApi } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

test.use({ viewport: { width: 1440, height: 900 } })

const BETA = '10000000-0000-4000-8000-000000000002'
const ALPHA = PROJECT_IDS.alpha

const hit = (key: string, projectId: string, title: string, archived = false) => ({
  kind: 'issue',
  key,
  number: Number(key.split('-')[1]),
  projectId,
  title,
  titleMatches: [],
  status: { name: archived ? 'Terminé' : 'À faire', category: archived ? 'done' : 'todo' },
  excerpt: null,
  archived,
})

/** Une recherche qui sait, comme le serveur, qu'un chiffre seul désigne un numéro : les tickets qui le portent d'abord. */
const installNumberSearch = async (page: Page): Promise<URL[]> => {
  const requests: URL[] = []
  await page.route(
    (url: URL) => url.pathname === '/api/search',
    async (route: Route) => {
      const url = new URL(route.request().url())
      requests.push(url)
      const q = (url.searchParams.get('q') ?? '').trim()
      const found =
        q === '7' || q === '#7'
          ? [
              hit('ALP-7', PROJECT_IDS.alpha, 'Recette'),
              hit('BET-7', BETA, 'Livraison de la version', true),
            ]
          : []
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ results: found }),
      })
    },
  )

  return requests
}

const results = (page: Page) => page.getByRole('listbox', { name: 'Résultats' })
const topbarOptions = (page: Page) =>
  page.getByRole('listbox', { name: 'Résultats de la recherche' }).getByRole('option')

test.describe('recherche par numéro', () => {
  test('la barre du haut trouve un numéro seul dans tous les projets, un ticket archivé marqué', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    const requests = await installNumberSearch(page)
    await page.goto('/accueil')
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()

    await page.getByRole('combobox', { name: 'Rechercher dans les tickets et les pages' }).fill('7')

    const options = topbarOptions(page)
    await expect(options.first()).toContainText('ALP-7')
    await expect(options.nth(1)).toContainText('BET-7')
    await expect(options.nth(1)).toContainText('archivé')
    expect(requests.at(-1)?.searchParams.get('q')).toBe('7')
    expect(requests.at(-1)?.searchParams.get('context')).toBeNull()
  })

  test('dans un projet, la recherche envoie le projet comme contexte', async ({ page }) => {
    await installTicketScreens(page)
    const requests = await installNumberSearch(page)
    await page.goto(`/projets/${ALPHA}/tickets`)

    await page.getByRole('combobox', { name: 'Rechercher dans les tickets et les pages' }).fill('7')

    await expect(topbarOptions(page).first()).toContainText('ALP-7')
    expect(requests.at(-1)?.searchParams.get('context')).toBe(ALPHA)
  })

  test('la palette de commandes trouve un numéro seul et marque le ticket archivé', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await installNumberSearch(page)
    await page.goto('/accueil')
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()
    await page.keyboard.press('Control+k')

    await page.getByRole('combobox', { name: /Aller à un projet/ }).fill('7')

    const list = results(page)
    await expect(list.getByRole('option', { name: /ALP-7 Recette/ })).toBeVisible()
    await expect(list.getByRole('option', { name: /BET-7 Livraison/ })).toContainText('archivé')
  })
})
