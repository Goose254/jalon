import type { Page } from '@playwright/test'

import { installOverviewApi } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

test.use({ viewport: { width: 1280, height: 720 } })

const results = (page: Page) => page.getByRole('listbox', { name: 'Résultats' })

const palette = (page: Page) => page.getByRole('combobox', { name: /Aller à un projet/ })

test.describe('palette de commandes', () => {
  test("Ctrl+K ouvre la palette, les récents d'abord, et un ticket récent s'ouvre au clavier seul", async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await page.goto('/accueil')
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()

    await page.keyboard.press('Control+k')

    const input = palette(page)
    await expect(input).toBeFocused()
    await expect(results(page).getByRole('option').first()).toContainText("ALP-4 Erreur à l'export")
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets/4$`))
    await expect(palette(page)).toHaveCount(0)
  })

  test('la saisie filtre les sections et les projets ; la recherche part après une pause', async ({
    page,
  }) => {
    await installTicketScreens(page)
    const api = await installOverviewApi(page, {
      search: [
        {
          kind: 'issue',
          key: 'ALP-2',
          number: 2,
          projectId: PROJECT_IDS.alpha,
          title: 'Page de connexion',
          titleMatches: [],
          status: { name: 'À faire', category: 'todo' },
          excerpt: null,
        },
      ],
    })
    await page.goto('/accueil')
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()
    await page.keyboard.press('Control+k')

    await palette(page).fill('connexion')

    await expect(
      results(page).getByRole('option', { name: /ALP-2 Page de connexion/ }),
    ).toBeVisible()
    expect(api.seen.some((entry) => entry.startsWith('GET /search?q=connexion'))).toBe(true)
    await palette(page).fill('mes tick')
    await expect(results(page).getByRole('option', { name: 'Mes tickets' })).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/mes-tickets$/)
  })

  test('Échap la referme, le focus revient à sa place et Tab ne sort pas de la boîte', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await page.goto('/accueil')
    await page.getByRole('button', { name: 'Créer un ticket' }).focus()

    await page.keyboard.press('Control+k')
    await expect(palette(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    expect(
      await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null),
    ).toBe(true)
    await page.keyboard.press('Escape')

    await expect(palette(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Créer un ticket' })).toBeFocused()
  })

  test("les raccourcis d'une touche naviguent, mais jamais pendant la frappe dans un champ", async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await page.goto('/accueil')
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()

    await page.keyboard.press('g')
    await page.keyboard.press('t')
    await expect(page).toHaveURL(/\/mes-tickets$/)
    await page.keyboard.press('g')
    await page.keyboard.press('p')
    await expect(page).toHaveURL(/\/projets$/)

    // Dans le champ de recherche de la barre du haut, les touches s'écrivent.
    await page.getByRole('combobox', { name: 'Rechercher dans les tickets et les pages' }).focus()
    await page.keyboard.type('gt?c')
    await expect(page).toHaveURL(/\/projets$/)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(
      page.getByRole('combobox', { name: 'Rechercher dans les tickets et les pages' }),
    ).toHaveValue('gt?c')
  })

  test("« ? » montre l'aide, qui peut couper les raccourcis d'une touche sur ce navigateur", async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await page.goto('/accueil')
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()

    await page.keyboard.press('?')
    const dialog = page.getByRole('dialog', { name: 'Raccourcis clavier' })
    await expect(dialog).toContainText('Ouvrir la palette de commandes')
    await dialog.getByRole('switch').uncheck({ force: true })
    await page.keyboard.press('Escape')
    await page.keyboard.press('g')
    await page.keyboard.press('t')

    await expect(page).toHaveURL(/\/accueil$/)
    expect(await page.evaluate(() => window.localStorage.getItem('jalon.shortcuts'))).toBe('off')
  })

  test("sur un ticket, la palette propose de se l'assigner et de changer le statut", async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets/1`)
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()

    await page.keyboard.press('Control+k')
    await palette(page).fill('statut')

    await expect(results(page).getByRole('option', { name: 'Changer le statut' })).toBeVisible()
    await palette(page).fill('assigner')
    await expect(results(page).getByRole('option', { name: "Me l'assigner" })).toBeVisible()
  })
})
