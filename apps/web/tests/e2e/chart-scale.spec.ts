import { type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installReportsApi } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

const REPORTS = `/projets/${PROJECT_IDS.alpha}/rapports`
const VIEWS: readonly string[] = ['burndown', 'velocity', 'flow', 'cycle', 'version']

/** Hauteur de la racine en pixels : l'unité qui porte l'échelle typographique. */
const rootFont = (page: Page): Promise<number> =>
  page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))

for (const width of [1280, 1920]) {
  test.describe(`graphiques à ${width} px`, () => {
    test.use({ viewport: { width, height: 1000 } })

    for (const view of VIEWS) {
      test(`rapport ${view} : graphique borné à l'échelle du texte, tuiles au gabarit des autres`, async ({
        page,
      }) => {
        await installTicketScreens(page)
        await installReportsApi(page)
        await page.goto(`${REPORTS}?rapport=${view}`)
        const svg = page.locator('figure svg[role="group"]').first()
        await expect(svg).toBeVisible()
        await snap(page, `item3-report-${view}-${width}`)

        const root: number = await rootFont(page)
        const box = (await svg.boundingBox())!
        // Hauteur bornée en unités de la racine, jamais au gré de la fenêtre ; largeur raisonnable dans sa carte.
        expect(box.height).toBeLessThanOrEqual(20 * root)
        expect(box.height).toBeGreaterThanOrEqual(10 * root)
        expect(box.width).toBeLessThanOrEqual(60 * root)

        // Texte des axes et de la légende : à la taille du texte secondaire, ni plus ni moins.
        const tick: number = await page
          .locator('figure svg[role="group"] text')
          .first()
          .evaluate((node: Element) => {
            const matrix = (node as SVGGraphicsElement).getScreenCTM()!

            return parseFloat(getComputedStyle(node).fontSize) * matrix.a
          })
        expect(tick).toBeGreaterThanOrEqual(0.85 * root)
        expect(tick).toBeLessThanOrEqual(1 * root)
      })
    }
  })
}
