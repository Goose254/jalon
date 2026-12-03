import { type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installNotificationsApi } from '@tests/e2e/support/notificationsApi'
import { installOverviewApi } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens, installTicketScreens } from '@tests/e2e/support/ticketsApi'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation principale' })
const opener = (page: Page) => page.getByRole('button', { name: 'Ouvrir la navigation' })

test.describe('navigation en tiroir à 390 x 844', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('la navigation se replie : un bouton du haut ouvre le tiroir, Échap le ferme et rend le focus', async ({
    page,
  }) => {
    await installPlanningScreens(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)

    await expect(nav(page)).toBeHidden()
    await expect(opener(page)).toBeVisible()
    await snap(page, 'item6-phone-tickets')
    await opener(page).click()
    await expect(nav(page)).toBeVisible()
    await expect(nav(page).getByRole('button', { name: 'Fermer' })).toBeFocused()
    // Le tiroir glisse : on photographie sa position finale.
    await page.waitForTimeout(400)
    await snap(page, 'item6-phone-drawer')

    await page.keyboard.press('Escape')
    await expect(nav(page)).toBeHidden()
    await expect(opener(page)).toBeFocused()
  })

  test("le choix d'une entrée ferme le tiroir", async ({ page }) => {
    await installPlanningScreens(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)

    await opener(page).click()
    await nav(page).getByRole('link', { name: 'Mes tickets' }).click()
    await expect(page).toHaveURL(/\/mes-tickets/)
    await expect(nav(page)).toBeHidden()
  })

  test("les pages ont des marges normales et ne défilent pas à l'horizontale", async ({ page }) => {
    await installPlanningScreens(page)
    for (const path of [
      `/projets/${PROJECT_IDS.alpha}/tickets`,
      `/projets/${PROJECT_IDS.alpha}/tableau`,
      '/mes-tickets',
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      const gutter: number = await page.evaluate(() => {
        const main = document.getElementById('contenu')!

        return parseFloat(getComputedStyle(main).paddingLeft)
      })
      expect(gutter).toBeLessThanOrEqual(20)
      await snap(page, `item6-phone${path.replaceAll('/', '-')}`)
      const overflow: number = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })

  test("dans un espace documentaire, le même tiroir porte la navigation et l'arbre", async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)

    await opener(page).click()
    await expect(nav(page).getByRole('link', { name: 'Mes tickets' })).toBeVisible()
    await expect(nav(page).getByRole('tree', { name: 'Arbre des pages' })).toBeVisible()
  })

  test("l'accueil tient sur l'écran étroit", async ({ page }) => {
    await installTicketScreens(page)
    await installNotificationsApi(page)
    await installOverviewApi(page)
    await page.goto('/accueil')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await snap(page, 'item6-phone-home')
    const overflow: number = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
