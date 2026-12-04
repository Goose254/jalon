import { type Locator, type Page } from '@playwright/test'

import { mockAccountApi } from '@tests/e2e/support/accountApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

const SCREENS: readonly { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    name: 'liste des tickets',
    open: async (page: Page): Promise<void> => {
      await installTicketScreens(page)
      await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)
    },
  },
  {
    name: 'sécurité du compte',
    open: async (page: Page): Promise<void> => {
      await mockAccountApi(page)
      await page.goto('/compte/securite')
    },
  },
  {
    name: 'fiche du ticket',
    open: async (page: Page): Promise<void> => {
      await installTicketScreens(page)
      await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets/2`)
    },
  },
]

const colorOf = async (button: Locator): Promise<string> =>
  button.evaluate((node: Element): string => getComputedStyle(node).color)

for (const theme of ['light', 'dark'] as const) {
  test.describe(`survol des boutons, thème ${theme}`, () => {
    test.use({ colorScheme: theme, viewport: { width: 1440, height: 900 } })

    for (const screen of SCREENS) {
      test(`${screen.name} : le texte d'un bouton garde sa couleur au survol`, async ({ page }) => {
        await screen.open(page)
        await expect(page.locator('main h1').first()).toBeVisible()
        const buttons = page.locator('.mantine-Button-root:not(:disabled, [data-disabled])')
        await expect(buttons.first()).toBeVisible()
        const count: number = await buttons.count()
        expect(count).toBeGreaterThan(0)
        for (let index = 0; index < count; index += 1) {
          const button = buttons.nth(index)
          if (!(await button.isVisible())) {
            continue
          }
          await page.mouse.move(0, 0)
          const rest: string = await colorOf(button)
          await button.hover()
          // La couleur du texte ne s'anime que vers elle-même : le survol ne change que le fond.
          await expect.poll((): Promise<string> => colorOf(button)).toBe(rest)
        }
      })
    }
  })
}
