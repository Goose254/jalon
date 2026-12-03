import { expect as baseExpect, type Page } from '@playwright/test'

import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { test } from '@tests/e2e/support/test'

const BASE = `/projets/${PROJECT_IDS.alpha}`

const item = (page: Page, key: string) =>
  page.getByRole('listitem').filter({ hasText: key }).first()

// Le serveur de développement compile chaque module à la première visite : les attentes sont plus larges.
const expect = baseExpect.configure({ timeout: 12_000 })

test.use({ viewport: { width: 1440, height: 1100 } })

test.describe('avatar choisi du responsable, sur le tableau et le backlog', () => {
  for (const screen of ['tableau', 'backlog'] as const) {
    test(`le ${screen} montre l'image intégrée du responsable, et les initiales sans avatar choisi`, async ({
      page,
    }) => {
      await installBoardScreens(page)
      await page.goto(`${BASE}/${screen}`)

      const chosen = item(page, 'ALP-2').locator('[data-avatar-kind]')
      await expect(chosen).toHaveAttribute('data-avatar-kind', 'preset')
      await expect(chosen.locator('[data-preset="orbit"]')).toBeVisible()
      await expect(item(page, 'ALP-1').locator('[data-avatar-kind="preset"]')).toHaveCount(0)
    })
  }
})
