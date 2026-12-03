import { type Page } from '@playwright/test'

import { installProjectsApi } from '@tests/e2e/support/projectsApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation principale' })

test.describe('navigation latérale : défilement et marque', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('ne défile jamais de côté, hors des documents comme dedans', async ({ page }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    for (const path of ['/projets', `/espaces/WIKI/pages/${PAGE_IDS.install}`]) {
      await page.goto(path)
      await expect(nav(page)).toBeVisible()
      const overflow: number = await nav(page).evaluate(
        (node: Element): number => node.scrollWidth - node.clientWidth,
      )
      expect(overflow, path).toBeLessThanOrEqual(0)
      await expect(nav(page).getByRole('separator')).toBeVisible()
    }
  })

  test('la marque réagit au survol : le point du j saute et le piquet oscille, une fois', async ({
    page,
  }) => {
    await installProjectsApi(page)
    await page.goto('/projets')
    const logo = nav(page).getByRole('img', { name: 'Jalon' })
    await expect(logo).toBeVisible()
    const running = (): Promise<string[]> =>
      nav(page).evaluate((node: Element): string[] =>
        node
          .getAnimations({ subtree: true })
          .map((animation: Animation): string =>
            animation instanceof CSSAnimation
              ? `${animation.animationName}:${animation.effect?.getComputedTiming().iterations}`
              : '',
          ),
      )

    expect(await running()).toEqual([])
    await logo.hover()
    const names: string[] = await running()
    expect(names.some((name: string): boolean => /hop/.test(name) && name.endsWith(':1'))).toBe(
      true,
    )
    expect(names.some((name: string): boolean => /sway/.test(name) && name.endsWith(':1'))).toBe(
      true,
    )
  })
})
