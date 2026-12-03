import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

type Rect = { top: number; bottom: number; left: number; right: number; height: number }

const rectOf = (locator: Locator): Promise<Rect> =>
  locator.evaluate((node: Element): Rect => {
    const rect: DOMRect = node.getBoundingClientRect()

    return {
      top: rect.top,
      bottom: rect.bottom,
      left: rect.left,
      right: rect.right,
      height: rect.height,
    }
  })

const tree = (page: Page): Locator => page.getByRole('navigation', { name: 'Arbre des pages' })

test.use({ viewport: { width: 1440, height: 900 } })

test("le bouton d'actions d'une ligne de l'arbre reste compact, centré et en retrait du bord", async ({
  page,
}: {
  page: Page
}) => {
  await installSpacesApi(page)
  await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)
  const trigger: Locator = tree(page).getByRole('button', { name: 'Actions sur Démarrage' })
  const row: Locator = trigger.locator('xpath=../..')
  await expect(row).toBeVisible()

  const before: Rect = await rectOf(row)
  await row.hover()
  await expect(trigger).toHaveCSS('opacity', '1')
  await snap(page, 'item2-tree-row-hover')
  const hovered: Rect = await rectOf(row)
  const button: Rect = await rectOf(trigger)
  const title: Rect = await rectOf(row.locator('[class*="titleText"]'))

  expect(hovered.height).toBe(before.height)
  expect(button.height).toBeLessThanOrEqual(hovered.height - 4)
  expect(button.top).toBeGreaterThanOrEqual(hovered.top)
  expect(button.bottom).toBeLessThanOrEqual(hovered.bottom)
  expect(button.left).toBeGreaterThanOrEqual(hovered.left)
  expect(hovered.right - button.right).toBeGreaterThanOrEqual(4)
  expect(
    Math.abs(button.top + button.height / 2 - (hovered.top + hovered.height / 2)),
  ).toBeLessThanOrEqual(1)
  expect(title.right).toBeLessThanOrEqual(button.left)

  await page.mouse.move(0, 0)
  await trigger.focus()
  await expect(trigger).toHaveCSS('opacity', '1')
  expect((await rectOf(row)).height).toBe(before.height)
})

test("un titre long s'arrête en points de suspension avant le bouton d'actions", async ({
  page,
}: {
  page: Page
}) => {
  const long: string = 'Un titre de page bien plus long que la largeur de la navigation latérale'
  await installSpacesApi(page)
  await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)
  const trigger: Locator = tree(page).getByRole('button', { name: 'Actions sur Démarrage' })
  const row: Locator = trigger.locator('xpath=../..')
  const text: Locator = row.locator('[class*="titleText"]')
  await expect(text).toBeVisible()
  await text.evaluate((node: Element, value: string): void => {
    node.textContent = value
  }, long)
  await row.hover()
  await expect(trigger).toHaveCSS('opacity', '1')
  await snap(page, 'item2-tree-row-long')

  await expect(text).toHaveCSS('text-overflow', 'ellipsis')
  expect((await rectOf(text)).right).toBeLessThanOrEqual((await rectOf(trigger)).left)
  expect((await rectOf(row)).right - (await rectOf(trigger)).right).toBeGreaterThanOrEqual(4)
})
