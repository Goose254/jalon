import { type Page } from '@playwright/test'

import { mockAccountApi } from '@tests/e2e/support/accountApi'
import { snap } from '@tests/e2e/support/evidence'
import { expect, test } from '@tests/e2e/support/test'

const table = (page: Page) =>
  page.getByRole('table', { name: 'Assistants autorisés sur votre compte' })

for (const width of [1280, 1440]) {
  test.describe(`assistants connectés à ${width} px`, () => {
    test.use({ viewport: { width, height: 1000 } })

    test("le bouton « Révoquer » reste dans la carte et le nom de l'application ne se coupe pas mal", async ({
      page,
    }) => {
      await mockAccountApi(page)
      await page.goto('/compte/securite')
      await expect(table(page)).toBeVisible()
      await table(page).scrollIntoViewIfNeeded()
      await snap(page, `item8-assistants-${width}`)

      const card = await table(page).locator('xpath=ancestor::section[1]').boundingBox()
      const button = await page
        .getByRole('button', { name: "Révoquer l'accès de Claude Code" })
        .boundingBox()
      expect(button!.x + button!.width).toBeLessThanOrEqual(card!.x + card!.width)
      // Le tableau tient dans sa carte sans défiler.
      const scrolls: boolean = await table(page).evaluate((node: Element) => {
        const wrap = node.parentElement!

        return wrap.scrollWidth > wrap.clientWidth
      })
      expect(scrolls).toBe(false)
      // Le nom tient sur une ligne ; la mention « déclaré » passe dessous, jamais au milieu d'un mot.
      const name = table(page).getByText('Claude Code', { exact: true })
      const lines: number = await name.evaluate((node: Element) => {
        const rect = node.getBoundingClientRect()

        return Math.round(rect.height / parseFloat(getComputedStyle(node).lineHeight))
      })
      expect(lines).toBe(1)
    })
  })
}
