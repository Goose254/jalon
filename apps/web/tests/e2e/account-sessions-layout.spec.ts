import { type Page } from '@playwright/test'

import { mockAccountApi } from '@tests/e2e/support/accountApi'
import { expect, test } from '@tests/e2e/support/test'

const table = (page: Page) =>
  page.getByRole('table', { name: 'Sessions ouvertes sur votre compte' })

for (const width of [1280, 1440]) {
  test.describe(`sessions ouvertes à ${width} px`, () => {
    test.use({ viewport: { width, height: 1000 } })

    test('les boutons de fermeture restent dans la carte, sans défilement', async ({ page }) => {
      await mockAccountApi(page)
      await page.goto('/compte/securite')
      await expect(table(page)).toBeVisible()
      await table(page).scrollIntoViewIfNeeded()

      const card = await table(page).locator('xpath=ancestor::section[1]').boundingBox()
      const buttons = table(page).getByRole('button')
      const count: number = await buttons.count()
      expect(count).toBeGreaterThan(0)
      for (let index: number = 0; index < count; index += 1) {
        const box = await buttons.nth(index).boundingBox()
        expect(box!.x + box!.width).toBeLessThanOrEqual(card!.x + card!.width)
      }
      const scrolls: boolean = await table(page).evaluate((node: Element) => {
        const wrap = node.parentElement!

        return wrap.scrollWidth > wrap.clientWidth
      })
      expect(scrolls).toBe(false)
    })
  })
}
