import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { LAYOUT_VARIANTS, overflow, seedVariant } from '@tests/e2e/support/layoutVariants'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

const P = `/projets/${PROJECT_IDS.alpha}`

const toolbar = (page: Page): Locator => page.getByRole('search', { name: 'Filtres du tableau' })
const columns = (page: Page): Locator => page.getByRole('region', { name: 'Colonnes du tableau' })
const opener = (page: Page): Locator => toolbar(page).getByRole('button', { name: /^Filtres/ })

/** Distance entre le haut de la barre de filtres et celui des colonnes, en pixels. */
const toolbarSpan = async (page: Page): Promise<number> => {
  const bar = (await toolbar(page).boundingBox())!
  const grid = (await columns(page).boundingBox())!

  return Math.round(grid.y - bar.y)
}

for (const width of [360, 390]) {
  for (const variant of LAYOUT_VARIANTS) {
    test.describe(`tableau à ${width} px, ${variant.name}`, () => {
      test.use({ viewport: { width, height: 800 }, colorScheme: variant.colorScheme })

      test('la recherche reste en vue, les autres filtres passent derrière « Filtres »', async ({
        page,
      }: {
        page: Page
      }) => {
        await seedVariant(page, variant)
        await installBoardScreens(page)
        await page.goto(`${P}/tableau`)
        await expect(columns(page)).toBeVisible()
        await page.waitForTimeout(300)
        await snap(page, `board-phone-${width}-${variant.name}`)

        await expect(toolbar(page).getByRole('searchbox', { name: 'Titre' })).toBeVisible()
        await expect(toolbar(page).getByLabel('Responsable', { exact: true })).toHaveCount(0)
        expect(await toolbarSpan(page)).toBeLessThanOrEqual(200)
        expect(await overflow(page)).toBeLessThanOrEqual(0)

        await expect(opener(page)).toHaveText('Filtres')
        await opener(page).click()
        const sheet: Locator = page.getByRole('dialog', { name: 'Filtres du tableau' })
        await expect(sheet).toBeVisible()
        const box = (await sheet.boundingBox())!
        expect(Math.round(box.width)).toBe(width)
        await sheet.getByLabel('Responsable', { exact: true }).selectOption({ label: 'Moi' })
        await expect(page).toHaveURL(/assignee=me/)
        await page.waitForTimeout(400)
        await snap(page, `board-phone-${width}-${variant.name}-sheet`)
        await page.keyboard.press('Escape')
        await expect(sheet).toBeHidden()
        await expect(opener(page)).toBeFocused()
        await expect(opener(page)).toHaveText('Filtres (1)')
      })
    })
  }
}

for (const width of [768, 1280, 1440]) {
  test.describe(`tableau à ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } })

    test('les filtres restent tous dans la barre', async ({ page }: { page: Page }) => {
      await installBoardScreens(page)
      await page.goto(`${P}/tableau`)
      await expect(columns(page)).toBeVisible()
      await page.waitForTimeout(300)
      await snap(page, `board-wide-${width}`)
      for (const name of ['Responsable', 'Epic', 'Type', 'Étiquettes', 'Titre']) {
        await expect(toolbar(page).getByLabel(name, { exact: true })).toBeVisible()
      }
      await expect(opener(page)).toHaveCount(0)
      expect(await overflow(page)).toBeLessThanOrEqual(0)
    })
  })
}
