import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens } from '@tests/e2e/support/ticketsApi'

const P = `/projets/${PROJECT_IDS.alpha}`

type Box = { top: number; height: number; left: number; width: number }

const boxOf = async (locator: Locator): Promise<Box> => {
  const box = await locator.evaluate((node: Element) => {
    const rect = node.getBoundingClientRect()

    return { top: rect.top, height: rect.height, left: rect.left, width: rect.width }
  })

  return box
}

/** Boîtes des contrôles (select, input) d'une barre de filtres, dans l'ordre. */
const controls = (bar: Locator): Locator =>
  bar.locator('select, input:not([type="radio"]):not([type="checkbox"])')

for (const theme of ['light', 'dark'] as const) {
  test.describe(`barres de filtres (${theme})`, () => {
    test.use({ viewport: { width: 1600, height: 900 }, colorScheme: theme })

    test('tableau : les contrôles partagent haut et hauteur malgré une aide sous un champ', async ({
      page,
    }) => {
      await installBoardScreens(page, { sprints: true })
      await page.goto(`${P}/tableau`)
      const bar = page.getByRole('search', { name: 'Filtres du tableau' })
      await expect(bar).toBeVisible()
      await snap(page, `item1-board-toolbar-${theme}`)

      const boxes: Box[] = []
      const all = controls(bar)
      for (let index = 0; index < (await all.count()); index += 1) {
        boxes.push(await boxOf(all.nth(index)))
      }
      expect(boxes.length).toBeGreaterThanOrEqual(5)
      const tops = new Set(boxes.map((box: Box): number => Math.round(box.top)))
      const heights = new Set(boxes.map((box: Box): number => Math.round(box.height)))
      expect([...tops]).toHaveLength(1)
      expect([...heights]).toHaveLength(1)

      const labels: number[] = await bar
        .locator('label')
        .evaluateAll((nodes: Element[]): number[] =>
          nodes
            .filter((node: Element): boolean => {
              const control = (node as HTMLLabelElement).control as HTMLInputElement | null

              return control !== null && !['radio', 'checkbox'].includes(control.type)
            })
            .map((node: Element): number => Math.round(node.getBoundingClientRect().bottom)),
        )
      expect(new Set(labels).size).toBe(1)
    })

    test('icône de recherche centrée dans son champ, au même retrait que le chevron à droite', async ({
      page,
    }) => {
      await installBoardScreens(page, { sprints: true })
      await page.goto(`${P}/tableau`)
      const bar = page.getByRole('search', { name: 'Filtres du tableau' })
      const input: Locator = bar.getByRole('searchbox')
      const field: Box = await boxOf(input)
      const glyph: Box = await boxOf(bar.locator('[data-position="left"] svg').first())
      expect(Math.abs(glyph.top + glyph.height / 2 - (field.top + field.height / 2))).toBeLessThan(
        1,
      )
      const select: Box = await boxOf(bar.locator('select').first())
      const chevron: Box = await boxOf(bar.locator('[data-position="right"] svg').first())
      expect(
        Math.abs(chevron.top + chevron.height / 2 - (select.top + select.height / 2)),
      ).toBeLessThan(1)
      // Le retrait de l'icône à gauche égale celui du chevron à droite.
      const leftInset: number = glyph.left - field.left
      const rightInset: number = select.left + select.width - (chevron.left + chevron.width)
      expect(Math.abs(leftInset - rightInset)).toBeLessThan(2)
    })

    test('liste des tickets : champs et bouton de création alignés sur les contrôles', async ({
      page,
    }) => {
      await installPlanningScreens(page)
      await page.goto(`${P}/tickets`)
      const bar = page.getByRole('search', { name: 'Filtrer les tickets' })
      await expect(bar).toBeVisible()
      await snap(page, `item1-tickets-toolbar-${theme}`)
      const tops = new Set<number>()
      const all = controls(bar)
      for (let index = 0; index < (await all.count()); index += 1) {
        tops.add(Math.round((await boxOf(all.nth(index))).top))
      }
      // La barre tient sur une ou deux rangées ; dans chacune, les contrôles partagent le même haut.
      expect(tops.size).toBeLessThanOrEqual(2)
      const create = await boxOf(page.getByRole('button', { name: /Nouveau ticket|Créer/ }).first())
      const control = await boxOf(all.first())
      expect(
        Math.abs(create.top + create.height / 2 - (control.top + control.height / 2)),
      ).toBeLessThan(1)
    })
  })
}

export const unused = (_page: Page): void => undefined
