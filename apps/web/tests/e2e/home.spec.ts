import type { Page } from '@playwright/test'

import { installNotificationsApi } from '@tests/e2e/support/notificationsApi'
import { EMPTY_HOME, FULL_HOME, installOverviewApi } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

test.use({ viewport: { width: 1280, height: 720 } })

/** Une carte de la page : sa section, retrouvée par le titre qu'elle porte. */
const section = (page: Page, title: string | RegExp) =>
  page.locator('section').filter({
    has: page.getByRole('heading', { level: 2, name: title, exact: typeof title === 'string' }),
  })

test.describe("page d'accueil", () => {
  test("montre ce qui est assigné par projet, en retard d'abord, les notifications, le suivi, les sprints et les pages", async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await page.goto('/accueil')

    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Accueil', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const assigned = section(page, /Ce qui m'est assigné/)
    await expect(assigned.getByRole('heading', { level: 3 })).toHaveText([
      /ALP\s*Refonte du portail/,
      /BET\s*Application mobile/,
    ])
    const rows = assigned.getByRole('listitem')
    await expect(rows.nth(0)).toContainText('ALP-3')
    await expect(rows.nth(0)).toContainText('En retard depuis le')
    await expect(rows.nth(1)).toContainText('ALP-4')
    await expect(rows.nth(1)).toContainText('Échéance')
    await expect(rows.nth(2)).toContainText('BET-7')

    const notifications = section(page, /Mentions et assignations/)
    await expect(notifications).toContainText(
      '2 non lue(s) sur des tickets, 1 mention(s) dans des pages.',
    )
    await expect(section(page, /Suivis qui ont changé/)).toContainText('Maquette du portail')
    const sprint = section(page, 'Sprints actifs')
    await expect(sprint).toContainText('ALP - Sprint 7')
    await expect(
      sprint.getByRole('progressbar', { name: 'Avancement du sprint Sprint 7' }),
    ).toHaveAttribute('value', '1')
    await expect(sprint).toContainText('1 ticket(s) terminé(s) sur 4, 3 point(s) sur 13')
    const pages = section(page, 'Pages')
    await expect(pages).toContainText('Notes de conception')
    await expect(pages).toContainText("Guide d'accueil")
    await expect(section(page, 'Consultés récemment')).toContainText('ALP-4')
  })

  test('tient à 1280 x 720 sans défilement horizontal', async ({ page }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await page.goto('/accueil')
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )

    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('un long titre de mention reste dans sa carte, coupé par une ellipse', async ({ page }) => {
    await installTicketScreens(page)
    const long: string = 'Un titre de ticket très long qui ne tient pas dans la colonne de droite '
    await installOverviewApi(page, {
      home: {
        ...FULL_HOME,
        notifications: {
          ...FULL_HOME.notifications,
          items: FULL_HOME.notifications.items.map((item) => ({
            ...item,
            issue: { ...item.issue, title: long.repeat(3) },
          })),
        },
      },
    })
    await page.goto('/accueil')
    const card = section(page, 'Mentions et assignations')
    const link = card.getByRole('link', { name: /Un titre de ticket très long/ })
    await expect(link).toBeVisible()

    // Le genre, le titre et la date tiennent dans la liste, sans rien de poussé hors de la carte.
    const list = await card.getByRole('list').boundingBox()
    const item = card.getByRole('listitem').first()
    for (const part of [
      link,
      item.getByText('Assigné', { exact: true }),
      item.locator('span').last(),
    ]) {
      const box = await part.boundingBox()
      expect(box!.x).toBeGreaterThanOrEqual(list!.x)
      expect(box!.x + box!.width).toBeLessThanOrEqual(list!.x + list!.width + 1)
    }
    const clipped: boolean = await link.evaluate(
      (node: Element): boolean => node.scrollWidth > node.clientWidth,
    )
    expect(clipped).toBe(true)
  })

  test('une personne qui arrive voit des états vides qui disent quoi faire', async ({ page }) => {
    await installTicketScreens(page)
    await installOverviewApi(page, { home: EMPTY_HOME, feed: [], recents: [] })
    await page.goto('/accueil')

    await expect(page.getByText('Aucun ticket ne vous est assigné.')).toBeVisible()
    await expect(page.getByText('Aucune notification non lue.')).toBeVisible()
    await expect(page.getByText("Aucun ticket suivi n'a changé.")).toBeVisible()
    await expect(page.getByText('Aucun sprint actif.')).toBeVisible()
    await expect(page.getByText('Aucune page récente ni favorite.')).toBeVisible()
    await expect(page.getByText("Rien d'ouvert récemment.")).toBeVisible()
    await expect(page.getByText("Rien ne s'est encore passé ici.")).toBeVisible()
    await expect(page.getByRole('link', { name: 'Parcourir les projets' })).toBeVisible()
  })

  test('« Créer un ticket » choisit le projet puis ouvre le formulaire de création', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await installOverviewApi(page)
    await page.goto('/accueil')

    await page.getByRole('button', { name: 'Créer un ticket' }).click()

    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets$`))
    await expect(page.getByRole('dialog', { name: 'Nouveau ticket' })).toBeVisible()
  })

  test('« Ouvrir les notifications » ouvre la cloche de la barre du haut', async ({ page }) => {
    await installTicketScreens(page)
    await installNotificationsApi(page)
    await installOverviewApi(page)
    await page.goto('/accueil')

    await page.getByRole('button', { name: 'Ouvrir les notifications' }).click()

    await expect(page.getByRole('dialog')).toBeVisible()
  })
})
