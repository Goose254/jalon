import { type Page } from '@playwright/test'

import { mockAccountApi } from '@tests/e2e/support/accountApi'
import { snap } from '@tests/e2e/support/evidence'
import { installNotificationsApi } from '@tests/e2e/support/notificationsApi'
import { installOverviewApi } from '@tests/e2e/support/overviewApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

/** Centres verticaux d'un repère et de l'entrée qu'il désigne. */
type Centres = { marker: number; item: number }

const FONT_SCALES: Record<string, number> = { small: 0.9, normal: 1, large: 1.1, xlarge: 1.25 }
const DENSITIES: Record<string, number> = { compact: 0.8, normal: 1, airy: 1.25 }

/** Garde un choix d'affichage sur le navigateur, comme après une visite précédente, puis recharge la page. */
const display = async (page: Page, fontScale: string, density: string): Promise<void> => {
  await page.evaluate(
    (choice: { fontScale: string; density: string; text: number; space: number }): void => {
      window.localStorage.setItem('jalon-display', JSON.stringify(choice))
    },
    { fontScale, density, text: FONT_SCALES[fontScale]!, space: DENSITIES[density]! },
  )
  await page.reload()
}

/** Jalon de l'entrée active de la navigation principale ; la rotation garde le centre en place. */
const navCentres = (page: Page): Promise<Centres> =>
  page
    .locator('nav a[aria-current="page"]:has([class*="navMarker"])')
    .first()
    .evaluate((item: Element): Centres => {
      const marker: DOMRect = item.querySelector('[class*="navMarker"]')!.getBoundingClientRect()
      const box: DOMRect = item.getBoundingClientRect()

      return { marker: marker.top + marker.height / 2, item: box.top + box.height / 2 }
    })

/** Jalon de la page courante de l'arbre, dessiné par `::before` : son centre se lit dans le style calculé. */
const treeCentres = (page: Page): Promise<Centres> =>
  page.locator('[data-current]').evaluate((row: Element): Centres => {
    const box: DOMRect = row.getBoundingClientRect()
    const style: CSSStyleDeclaration = getComputedStyle(row, '::before')
    const border: number = parseFloat(getComputedStyle(row).borderTopWidth) || 0

    return {
      marker: box.top + border + parseFloat(style.top) + parseFloat(style.height) / 2,
      item: box.top + box.height / 2,
    }
  })

test.use({ viewport: { width: 1440, height: 900 } })

test('le jalon de la navigation reste centré sur son entrée à chaque taille et densité', async ({
  page,
}: {
  page: Page
}) => {
  await installTicketScreens(page)
  await installNotificationsApi(page)
  await installOverviewApi(page)
  await mockAccountApi(page)
  await page.goto('/accueil')
  for (const fontScale of Object.keys(FONT_SCALES)) {
    for (const density of Object.keys(DENSITIES)) {
      await display(page, fontScale, density)
      await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()
      const centres: Centres = await navCentres(page)
      expect(
        Math.abs(centres.marker - centres.item),
        `${fontScale} ${density}`,
      ).toBeLessThanOrEqual(1)
    }
  }
  await snap(page, 'item3-nav-marker-airy-xlarge')
})

test("le jalon de l'arbre et celui de la navigation restent centrés dans un espace", async ({
  page,
}: {
  page: Page
}) => {
  await installSpacesApi(page)
  await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)
  for (const fontScale of Object.keys(FONT_SCALES)) {
    for (const density of Object.keys(DENSITIES)) {
      await display(page, fontScale, density)
      await expect(page.locator('[data-current]')).toBeVisible()
      const tree: Centres = await treeCentres(page)
      expect(
        Math.abs(tree.marker - tree.item),
        `arbre ${fontScale} ${density}`,
      ).toBeLessThanOrEqual(1)
      const nav: Centres = await navCentres(page)
      expect(
        Math.abs(nav.marker - nav.item),
        `navigation ${fontScale} ${density}`,
      ).toBeLessThanOrEqual(1)
    }
  }
  await snap(page, 'item3-tree-marker-airy-xlarge')
})
