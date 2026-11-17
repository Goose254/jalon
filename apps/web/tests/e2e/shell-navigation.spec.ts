import { expect, test, type Locator, type Page } from '@playwright/test'

import { installAdminApi } from '@tests/e2e/support/adminApi'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installPlanningScreens } from '@tests/e2e/support/ticketsApi'

const BASE = `/projets/${PROJECT_IDS.alpha}`
const nav = (page: Page): Locator => page.getByRole('navigation', { name: 'Navigation principale' })
const jalon = (page: Page): Locator => nav(page).locator('> span[aria-hidden]').nth(1)

test.use({ viewport: { width: 1440, height: 900 } })

test.describe('jalon de la navigation latérale', () => {
  test("voyage d'une entrée à l'autre, d'un groupe à l'autre", async ({ page }) => {
    await installAdminApi(page)
    await page.goto('/administration/utilisateurs')
    const users = nav(page).getByRole('link', { name: 'Utilisateurs' })
    await expect(users).toHaveAttribute('aria-current', 'page')
    await expect(jalon(page)).toHaveCSS('opacity', '1')

    const centre = async (): Promise<number> => {
      const box = (await jalon(page).boundingBox())!

      return box.y + box.height / 2
    }
    const target = async (name: string): Promise<number> => {
      const box = (await nav(page).getByRole('link', { name }).boundingBox())!

      return box.y + box.height / 2
    }
    expect(Math.abs((await centre()) - (await target('Utilisateurs')))).toBeLessThan(3)

    const before = await centre()
    const arrival = await target('Mes tickets')
    await nav(page).getByRole('link', { name: 'Mes tickets' }).click()
    const frames: number[] = []
    for (let step = 0; step < 8; step += 1) {
      frames.push(await centre())
      await page.waitForTimeout(25)
    }
    // Un seul élément se déplace : il passe par des positions intermédiaires, du groupe bas au groupe haut.
    expect(frames.some((y) => y < before - 5 && y > arrival + 5)).toBe(true)
    await page.waitForTimeout(400)
    expect(Math.abs((await centre()) - (await target('Mes tickets')))).toBeLessThan(3)
    await expect(nav(page).locator('> span[aria-hidden]')).toHaveCount(2)
  })

  test('ne bouge pas au premier affichage et se place sans voyage sous prefers-reduced-motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await installBoardScreens(page)
    await page.goto('/projets')
    await expect(jalon(page)).toHaveCSS('transition-duration', '0s')
    await nav(page).getByRole('link', { name: 'Mes tickets' }).click()
    await expect(nav(page).getByRole('link', { name: 'Mes tickets' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const link = (await nav(page).getByRole('link', { name: 'Mes tickets' }).boundingBox())!
    const box = (await jalon(page).boundingBox())!
    expect(Math.abs(box.y + box.height / 2 - (link.y + link.height / 2))).toBeLessThan(3)
  })

  test('ne propose plus « Tableaux » : les tableaux se rejoignent depuis un projet', async ({
    page,
  }) => {
    await installBoardScreens(page)
    await page.goto('/projets')

    await expect(nav(page).getByText('Tableaux')).toHaveCount(0)
    await expect(nav(page).getByText('Documents')).toBeVisible()
  })
})

test.describe("fil d'Ariane et titre du navigateur", () => {
  test('nomment le projet et la section', async ({ page }) => {
    await installPlanningScreens(page)
    await page.goto(`${BASE}/backlog`)

    const crumbs = page.getByRole('navigation', { name: "Fil d'Ariane" })
    await expect(crumbs.getByRole('listitem')).toHaveText([
      'Projets',
      'Refonte du portail',
      'Backlog',
    ])
    await expect(crumbs.getByRole('link', { name: 'Refonte du portail' })).toHaveAttribute(
      'href',
      BASE + '/tickets',
    )
    await expect(page).toHaveTitle('Backlog - Refonte du portail - Projets - Jalon')

    await page.goto(`${BASE}/parametres/membres`)
    await expect(crumbs.getByRole('listitem')).toHaveText([
      'Projets',
      'Refonte du portail',
      'Paramètres',
      'Membres',
    ])
    await expect(page).toHaveTitle('Membres - Paramètres - Refonte du portail - Projets - Jalon')
  })

  test('changent avec la page et existent sur les écrans publics', async ({ page }) => {
    await installPlanningScreens(page)
    await page.goto('/mes-tickets')
    await expect(page).toHaveTitle('Mes tickets - Jalon')
    await page.goto(`${BASE}/tickets/1`)
    await expect(page).toHaveTitle(/ALP-1 - Tickets - Refonte du portail/)
  })
})
