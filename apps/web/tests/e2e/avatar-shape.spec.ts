import { type Page } from '@playwright/test'

import { installOverviewApi } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

type Disc = { width: number; height: number; radius: string; sameLine: boolean }

const P = `/projets/${PROJECT_IDS.alpha}`

/** Chaque avatar visible : sa taille, son arrondi, et s'il partage la ligne de l'élément qui le suit. */
const discs = async (page: Page): Promise<Disc[]> =>
  page.locator('[data-avatar-size]').evaluateAll((nodes: Element[]): Disc[] =>
    nodes
      .filter((node: Element): boolean => node.getBoundingClientRect().width > 0)
      .map((node: Element): Disc => {
        const rect = node.getBoundingClientRect()
        const next = node.nextElementSibling?.getBoundingClientRect()

        return {
          width: Math.round(rect.width * 10) / 10,
          height: Math.round(rect.height * 10) / 10,
          radius: getComputedStyle(node).borderTopLeftRadius,
          sameLine:
            next === undefined ||
            next.width === 0 ||
            (next.top < rect.bottom && next.bottom > rect.top),
        }
      }),
  )

const SCREENS: readonly { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    name: 'liste des tickets',
    open: async (page: Page): Promise<void> => {
      await installTicketScreens(page)
      await page.goto(`${P}/tickets`)
    },
  },
  {
    name: 'fiche du ticket',
    open: async (page: Page): Promise<void> => {
      await installTicketScreens(page)
      await page.goto(`${P}/tickets/2`)
    },
  },
  {
    name: 'aperçu du projet',
    open: async (page: Page): Promise<void> => {
      await installTicketScreens(page)
      await installOverviewApi(page)
      await page.goto(`${P}/apercu`)
    },
  },
  {
    name: "historique d'une page",
    open: async (page: Page): Promise<void> => {
      await installSpacesApi(page)
      await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.home}?tab=history`)
    },
  },
]

for (const screen of SCREENS) {
  test(`avatars ronds, carrés et sur la ligne du nom : ${screen.name}`, async ({ page }) => {
    await screen.open(page)
    await expect(page.locator('main [data-avatar-size]').first()).toBeVisible()
    const found: Disc[] = await discs(page)
    expect(found.length).toBeGreaterThan(1)
    for (const disc of found) {
      expect(disc.width, JSON.stringify(disc)).toBe(disc.height)
      expect(disc.radius, JSON.stringify(disc)).toBe('50%')
      expect(disc.sameLine, JSON.stringify(disc)).toBe(true)
    }
  })
}
