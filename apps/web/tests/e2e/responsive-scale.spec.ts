import { type Page } from '@playwright/test'

import { installAdminApi } from '@tests/e2e/support/adminApi'
import { snap } from '@tests/e2e/support/evidence'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens } from '@tests/e2e/support/ticketsApi'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation principale' })
const opener = (page: Page) => page.getByRole('button', { name: 'Ouvrir la navigation' })

/** Texte le plus grand et densité la plus aérée, posés avant tout script comme après une visite précédente. */
const seedLargest = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'jalon-display',
      JSON.stringify({ fontScale: 'xlarge', density: 'airy', text: 1.25, space: 1.25 }),
    )
  })
}

/** Débordement horizontal de la page et de la zone principale, en pixels. */
const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const main = document.getElementById('contenu')!

    return Math.max(
      document.documentElement.scrollWidth - window.innerWidth,
      main.scrollWidth - main.clientWidth,
    )
  })

for (const width of [360, 768, 1280]) {
  test.describe(`texte le plus grand, densité aérée, à ${width} px`, () => {
    test.use({ viewport: { width, height: 800 } })

    test('la liste des tickets et son tableau tiennent dans la largeur', async ({ page }) => {
      await seedLargest(page)
      await installPlanningScreens(page)
      await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForTimeout(400)
      await snap(page, `scale-${width}-tickets`)
      expect(await overflow(page)).toBeLessThanOrEqual(0)
    })

    test('la navigation garde ses entrées lisibles', async ({ page }) => {
      await seedLargest(page)
      await installAdminApi(page)
      await page.goto('/administration/utilisateurs')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      if (width <= 768) {
        await opener(page).click()
        await expect(nav(page).getByRole('button', { name: 'Fermer' })).toBeFocused()
      }
      await page.waitForTimeout(400)
      await snap(page, `scale-${width}-nav`)
      const link = nav(page).getByRole('link', { name: 'Mes tickets' })
      await expect(link).toBeVisible()
      const fits: boolean = await link.evaluate(
        (element) => element.scrollWidth <= element.clientWidth + 1,
      )
      expect(fits).toBe(true)
      expect(await overflow(page)).toBeLessThanOrEqual(0)
    })
  })
}
