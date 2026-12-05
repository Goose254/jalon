import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { LAYOUT_VARIANTS, overflow, seedVariant } from '@tests/e2e/support/layoutVariants'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

/** Boîtes d'une ligne du backlog, arrondies au dixième de pixel. */
type RowGeometry = {
  row: Box
  key: Box
  title: Box
  /** Première ligne du titre, qui peut passer sur plusieurs */
  line: Box
  meta: Box
  menu: Box
  overflow: number
}

type Box = { left: number; top: number; right: number; bottom: number; middle: number }

const geometry = (row: Locator): Promise<RowGeometry> =>
  row.evaluate((node: Element): RowGeometry => {
    const link: Element = node.querySelector('[class*="rowTitle"] a')!
    const box = (element: Element | null, first: boolean = false): Box => {
      const rect: DOMRect = first ? element!.getClientRects()[0]! : element!.getBoundingClientRect()
      const round = (value: number): number => Math.round(value * 10) / 10

      return {
        left: round(rect.left),
        top: round(rect.top),
        right: round(rect.right),
        bottom: round(rect.bottom),
        middle: round(rect.top + rect.height / 2),
      }
    }

    return {
      row: box(node),
      key: box(node.querySelector('[class*="rowKey"]')),
      title: box(link),
      line: box(link, true),
      meta: box(node.querySelector('[class*="rowMeta"]')),
      menu: box(node.querySelector('[class*="rowActions"] button[aria-expanded]')),
      overflow: node.scrollWidth - node.clientWidth,
    }
  })

for (const width of [360, 390, 768]) {
  for (const variant of LAYOUT_VARIANTS) {
    test.describe(`backlog à ${width} px, ${variant.name}`, () => {
      test.use({ viewport: { width, height: 900 }, colorScheme: variant.colorScheme })

      test('la clé et le titre en tête, les infos dessous, le menu centré sur la première ligne', async ({
        page,
      }: {
        page: Page
      }) => {
        await seedVariant(page, variant)
        await installBoardScreens(page, { sprints: true })
        await page.goto(`/projets/${PROJECT_IDS.alpha}/backlog`)
        const rows: Locator = page.locator('li[class*="row"]')
        await expect(rows.first()).toBeVisible()
        await rows.first().scrollIntoViewIfNeeded()
        await page.waitForTimeout(300)
        await snap(page, `backlog-phone-${width}-${variant.name}`)

        expect(await overflow(page)).toBeLessThanOrEqual(0)
        for (const row of await rows.all()) {
          const found: RowGeometry = await geometry(row)
          const said: string = JSON.stringify(found)
          expect(found.overflow, said).toBeLessThanOrEqual(0)
          // Le titre commence sur la ligne de la clé, les infos viennent dessous.
          expect(Math.abs(found.line.middle - found.key.middle), said).toBeLessThanOrEqual(3)
          expect(found.meta.top, said).toBeGreaterThanOrEqual(found.title.bottom - 1)
          // Le menu : une cible tactile, au bord droit, centrée sur la première ligne du titre.
          expect(found.menu.bottom - found.menu.top, said).toBeGreaterThanOrEqual(44)
          expect(found.menu.right - found.menu.left, said).toBeGreaterThanOrEqual(44)
          expect(Math.abs(found.menu.middle - found.line.middle), said).toBeLessThanOrEqual(1.5)
          expect(found.row.right - found.menu.right, said).toBeLessThanOrEqual(16)
          expect(found.menu.left, said).toBeGreaterThanOrEqual(found.title.right - 1)
        }
      })
    })
  }
}
