import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { LAYOUT_VARIANTS, overflow, seedVariant } from '@tests/e2e/support/layoutVariants'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens, PLANNER_PERMISSIONS } from '@tests/e2e/support/ticketsApi'

const ALL_KEYS: string[] = [
  ...PLANNER_PERMISSIONS,
  'project.workflow.manage',
  'project.fields.manage',
]
const BASE = `/projets/${PROJECT_IDS.alpha}`

/** Onglets du projet dans leur ordre, avec le chemin de chacun. */
const TABS: readonly (readonly [string, string])[] = [
  ['Tickets', 'tickets'],
  ['Tableau', 'tableau'],
  ['Backlog', 'backlog'],
  ['Planification', 'versions'],
  ['Documents', 'documents'],
  ['Aperçu', 'apercu'],
  ['Paramètres', 'parametres/general'],
]

const more = (page: Page): Locator => page.getByRole('button', { name: 'Plus', exact: true })

/** Débordement de la barre d'onglets et écart entre l'onglet actif et les bords de la barre. */
const fit = (page: Page): Promise<{ overflow: number; outside: number }> =>
  page.getByRole('tablist').evaluate((list: Element) => {
    const bar: Element = list.parentElement!
    const frame: DOMRect = bar.getBoundingClientRect()
    const tab: DOMRect = list.querySelector('[aria-selected="true"]')!.getBoundingClientRect()

    return {
      overflow: Math.max(bar.scrollWidth - bar.clientWidth, list.scrollWidth - list.clientWidth),
      outside: Math.max(frame.left - tab.left, tab.right - frame.right, 0),
    }
  })

for (const width of [360, 390, 768]) {
  test.describe(`onglets du projet à ${width} px`, () => {
    test.use({ viewport: { width, height: 800 } })

    for (const [name, path] of TABS) {
      test(`l'onglet ${name} reste visible dans la barre quand il est actif`, async ({ page }) => {
        await installPlanningScreens(page, ALL_KEYS)
        await page.goto(`${BASE}/${path}`)
        const active: Locator = page.getByRole('tab', { name, exact: true })
        await expect(active).toBeVisible()
        await expect(active).toHaveAttribute('aria-selected', 'true')
        await page.waitForTimeout(300)
        await snap(page, `tabs-${width}-${path.split('/')[0]}`)
        const found = await fit(page)
        expect(found.overflow).toBeLessThanOrEqual(0)
        expect(found.outside).toBeLessThanOrEqual(0)
        expect(await overflow(page)).toBeLessThanOrEqual(0)
        if ((await more(page).count()) === 0) {
          await expect(page.getByRole('tab')).toHaveCount(TABS.length)
          return
        }

        // Au clavier : de l'onglet actif, Tab mène à « Plus », Entrée l'ouvre sur les onglets cachés.
        const shown: string[] = await page.getByRole('tab').allTextContents()
        const hidden: string[] = TABS.map(([label]) => label).filter(
          (label: string): boolean => !shown.includes(label),
        )
        await active.focus()
        await page.keyboard.press('Tab')
        await expect(more(page)).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(page.getByRole('menuitem')).toHaveText(hidden)
        // Mantine place le focus sur le menu juste après son ouverture.
        await page.waitForTimeout(150)
        await page.keyboard.press('Escape')
        await expect(page.getByRole('menuitem')).toHaveCount(0)
        await expect(more(page)).toBeFocused()
      })
    }
  })
}

for (const variant of LAYOUT_VARIANTS) {
  test.describe(`onglets du projet à 360 px, ${variant.name}`, () => {
    test.use({ viewport: { width: 360, height: 800 }, colorScheme: variant.colorScheme })

    test('le dernier onglet actif reste dans la barre, sans débordement', async ({ page }) => {
      await seedVariant(page, variant)
      await installPlanningScreens(page, ALL_KEYS)
      await page.goto(`${BASE}/parametres/general`)
      await expect(page.getByRole('tab', { name: 'Paramètres' })).toBeVisible()
      await page.waitForTimeout(300)
      await snap(page, `tabs-360-${variant.name}`)
      const found = await fit(page)
      expect(found.overflow).toBeLessThanOrEqual(0)
      expect(found.outside).toBeLessThanOrEqual(0)
    })
  })
}
