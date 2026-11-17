import { expect, test } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installPlanningScreens, PLANNER_PERMISSIONS } from '@tests/e2e/support/ticketsApi'

test.use({ viewport: { width: 1280, height: 800 } })

test.describe('barre des onglets du projet à 1280 px', () => {
  test('défile à l horizontale au lieu de déborder la page, et reste utilisable au clavier', async ({
    page,
  }) => {
    await installPlanningScreens(page, [
      ...PLANNER_PERMISSIONS,
      'project.workflow.manage',
      'project.fields.manage',
    ])
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)

    const tabs = page.getByRole('tab')
    await expect(tabs.first()).toBeVisible()
    expect(await tabs.count()).toBeGreaterThanOrEqual(10)

    const bar = page.getByRole('tablist').locator('xpath=..').locator('xpath=..')
    const metrics = await bar.evaluate((element) => ({
      overflow: getComputedStyle(element).overflowX,
      scrolls: element.scrollWidth > element.clientWidth,
    }))
    expect(metrics.overflow).toBe('auto')
    expect(metrics.scrolls).toBe(true)
    const pageOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(pageOverflow).toBeLessThanOrEqual(0)

    // Les flèches parcourent les onglets : le dernier devient visible dans la barre.
    await page.getByRole('tab', { name: 'Tickets' }).focus()
    for (let step = 0; step < 10; step += 1) {
      await page.keyboard.press('ArrowRight')
    }
    const last = page.getByRole('tab', { name: 'Champs' })
    await expect(last).toBeFocused()
    const inside = await last.evaluate((element) => {
      const tab = element.getBoundingClientRect()
      const scroller = element
        .closest('[role="tablist"]')!
        .parentElement!.parentElement!.getBoundingClientRect()

      return tab.left >= scroller.left - 1 && tab.right <= scroller.right + 1
    })
    expect(inside).toBe(true)
  })

  test("l'onglet courant est ramené dans la barre quand on ouvre la feuille de route", async ({
    page,
  }) => {
    await installPlanningScreens(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/feuille-de-route`)

    await expect(page.getByRole('tab', { name: 'Feuille de route' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(page.getByRole('tab', { name: 'Feuille de route' })).toBeInViewport()
  })
})
