import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

const P = `/projets/${PROJECT_IDS.alpha}`

/** Bords gauches et centres verticaux d'une ligne ou d'une carte ; `null` pour un élément absent. */
type Cells = {
  key: string
  typeLeft: number
  priorityLeft: number
  pointsLeft: number | null
  avatarLeft: number | null
  middles: number[]
}

const measure = (items: Locator, parts: string): Promise<Cells[]> =>
  items.evaluateAll(
    (nodes: Element[], selectors: string): Cells[] =>
      nodes.map((node: Element): Cells => {
        const [key, title, type, priority, points, avatar] = selectors
          .split('|')
          .map((selector: string): Element | null => node.querySelector(selector))
        const box = (element: Element | null | undefined): DOMRect | null =>
          element === null || element === undefined ? null : element.getBoundingClientRect()
        const round = (value: number): number => Math.round(value * 10) / 10

        return {
          key: (key?.textContent ?? '').trim(),
          typeLeft: round(box(type)!.left),
          priorityLeft: round(box(priority)!.left),
          pointsLeft: box(points) === null ? null : round(box(points)!.left),
          avatarLeft: box(avatar) === null ? null : round(box(avatar)!.left),
          middles: [key, title, type, priority, points, avatar]
            .map(box)
            .filter((rect: DOMRect | null): rect is DOMRect => rect !== null)
            .map((rect: DOMRect): number => round(rect.top + rect.height / 2)),
        }
      }),
    parts,
  )

/** Pied d'une carte : décalages par rapport à la carte (et des points par rapport à la priorité), centres. */
type Foot = {
  type: number
  priority: number
  points: number | null
  avatar: number | null
  middles: number[]
}

const single = (values: (number | null)[]): number[] => [
  ...new Set(values.filter((value: number | null): value is number => value !== null)),
]

const expectCentred = (cells: Cells[]): void => {
  for (const cell of cells) {
    const spread: number = Math.max(...cell.middles) - Math.min(...cell.middles)
    expect(spread, JSON.stringify(cell)).toBeLessThanOrEqual(1)
  }
}

test.use({ viewport: { width: 1440, height: 1400 } })

test('backlog : type, priorité, points et responsable en colonnes, centrés sur la ligne', async ({
  page,
}: {
  page: Page
}) => {
  await installBoardScreens(page)
  await page.goto(`${P}/backlog`)
  const rows: Locator = page.locator('li[class*="row"]')
  await expect(rows).toHaveCount(5)
  await snap(page, 'item1-backlog-rows')

  const cells: Cells[] = await measure(
    rows,
    '[class*="rowKey"]|[class*="rowTitle"]|[class*="typeIcon"]|[data-level]|[class*="points"][aria-label]|[data-avatar-size]',
  )
  expect(cells.some((cell: Cells): boolean => cell.avatarLeft === null)).toBe(true)
  expect(cells.some((cell: Cells): boolean => cell.pointsLeft === null)).toBe(true)
  expect(single(cells.map((cell: Cells): number => cell.typeLeft))).toHaveLength(1)
  expect(single(cells.map((cell: Cells): number => cell.priorityLeft))).toHaveLength(1)
  expect(single(cells.map((cell: Cells): number | null => cell.pointsLeft))).toHaveLength(1)
  expect(single(cells.map((cell: Cells): number | null => cell.avatarLeft))).toHaveLength(1)
  expectCentred(cells)

  // La priorité au libellé le plus long tient dans sa colonne, avant celle des points.
  const priority: Locator = rows.first().locator('[data-level]')
  await priority.evaluate((node: Element): void => {
    node.lastChild!.textContent = 'Très haute'
  })
  const fits: boolean = await priority.evaluate(
    (node: Element): boolean =>
      node.getBoundingClientRect().right <= node.nextElementSibling!.getBoundingClientRect().left,
  )
  expect(fits).toBe(true)
})

test('tableau : type, priorité et points au même endroit sur chaque carte, responsable à droite', async ({
  page,
}: {
  page: Page
}) => {
  await installBoardScreens(page)
  await page.goto(`${P}/tableau`)
  const feet: Locator = page.locator('[class*="cardFoot"]')
  await expect(feet.first()).toBeVisible()
  await snap(page, 'item1-board-cards')

  const found: Foot[] = await feet.evaluateAll((nodes: Element[]): Foot[] =>
    nodes.map((foot: Element): Foot => {
      const card: DOMRect = foot.parentElement!.getBoundingClientRect()
      const at = (selector: string): DOMRect | null =>
        foot.querySelector(selector)?.getBoundingClientRect() ?? null
      const type: DOMRect = at('[class*="typeIcon"]')!
      const priority: DOMRect = at('[data-level]')!
      const points: DOMRect | null = at('[class*="points"]')
      const avatar: DOMRect | null = at('[data-avatar-size]')

      return {
        type: Math.round(type.left - card.left),
        priority: Math.round(priority.left - card.left),
        points: points === null ? null : Math.round(points.left - priority.right),
        avatar: avatar === null ? null : Math.round(card.right - avatar.right),
        middles: [type, priority, points, avatar]
          .filter((rect: DOMRect | null): rect is DOMRect => rect !== null)
          .map((rect: DOMRect): number => Math.round((rect.top + rect.height / 2) * 10) / 10),
      }
    }),
  )
  expect(found.length).toBeGreaterThan(3)
  expect(single(found.map((foot: Foot): number => foot.type))).toHaveLength(1)
  expect(single(found.map((foot: Foot): number => foot.priority))).toHaveLength(1)
  expect(single(found.map((foot: Foot): number | null => foot.points))).toHaveLength(1)
  expect(single(found.map((foot: Foot): number | null => foot.avatar))).toHaveLength(1)
  for (const foot of found) {
    const spread: number = Math.max(...foot.middles) - Math.min(...foot.middles)
    expect(spread, JSON.stringify(foot)).toBeLessThanOrEqual(1)
  }
})
