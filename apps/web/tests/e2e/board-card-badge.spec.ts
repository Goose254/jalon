import { type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

const BOARD = `/projets/${PROJECT_IDS.alpha}/tableau`
const LONG_EPIC = 'Refonte complète du portail des partenaires et de son espace client'

type Edges = { badgeRight: number; cardRight: number; toolLeft: number; clipped: boolean }

/** Bords de la pastille d'epic, de sa carte et du bouton de la même ligne, une fois le nom de l'epic allongé. */
const edges = async (page: Page): Promise<Edges> =>
  page
    .locator('li[id^="card-"]')
    .filter({ has: page.locator('[class*="cardEpic"]') })
    .first()
    .evaluate((card: Element, title: string): Edges => {
      const badge = card.querySelector('[class*="cardEpic"] > *') as HTMLElement
      const label = (badge.querySelector('.mantine-Badge-label') ?? badge) as HTMLElement
      label.textContent = title
      const tool = card.querySelector('[class*="cardTools"]')

      return {
        badgeRight: badge.getBoundingClientRect().right,
        cardRight: card.getBoundingClientRect().right,
        toolLeft: tool?.getBoundingClientRect().left ?? Number.POSITIVE_INFINITY,
        clipped: label.scrollWidth > label.clientWidth,
      }
    }, LONG_EPIC)

for (const width of [390, 1280, 1440]) {
  test(`à ${width} px, un long nom d'epic reste dans sa carte et se coupe`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await installBoardScreens(page)
    await page.goto(BOARD)
    await expect(page.locator('li[id^="card-"]').first()).toBeVisible()
    const found: Edges = await edges(page)
    await snap(page, `board-card-badge-${width}`)

    expect(found.badgeRight).toBeLessThanOrEqual(found.cardRight - 4)
    expect(found.badgeRight).toBeLessThanOrEqual(found.toolLeft)
    expect(found.clipped).toBe(true)
  })
}
