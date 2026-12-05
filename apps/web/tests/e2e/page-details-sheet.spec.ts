import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { LAYOUT_VARIANTS, seedVariant } from '@tests/e2e/support/layoutVariants'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const OPEN = `/espaces/WIKI/pages/${PAGE_IDS.home}`

const toggle = (page: Page): Locator =>
  page.locator('header[class*="slimBar"]').getByRole('button', { name: 'Panneau de la page' })
const sheet = (page: Page): Locator => page.getByRole('dialog', { name: 'Détails' })

/** Vrai quand le point au centre du bouton de navigation de la barre du haut tombe hors de la feuille et de son fond. */
const topbarReachable = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const opener = document.querySelector('button[aria-label="Ouvrir la navigation"]')
    if (opener === null) {
      return false
    }
    const rect: DOMRect = opener.getBoundingClientRect()
    const hit: Element | null = document.elementFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    )

    return hit !== null && opener.contains(hit)
  })

for (const width of [360, 390, 768]) {
  for (const variant of LAYOUT_VARIANTS) {
    test.describe(`panneau de la page à ${width} px, ${variant.name}`, () => {
      test.use({ viewport: { width, height: 800 }, colorScheme: variant.colorScheme })

      test("s'ouvre en panneau latéral par-dessus toute l'interface", async ({ page }) => {
        await seedVariant(page, variant)
        await installSpacesApi(page)
        await page.goto(OPEN)
        await toggle(page).click()
        await expect(sheet(page)).toBeVisible()
        await expect(sheet(page).getByRole('tab', { name: 'Commentaires' })).toBeVisible()
        await page.waitForTimeout(400)
        await snap(page, `page-sheet-${width}-${variant.name}`)

        const box = (await sheet(page).boundingBox())!
        expect(Math.round(box.y)).toBe(0)
        expect(Math.round(box.height)).toBe(800)
        expect(Math.round(box.x + box.width)).toBe(width)
        if (width < 640) {
          expect(Math.round(box.x)).toBe(0)
        }
        // La barre du haut est sous le fond : on ne l'atteint plus.
        expect(await topbarReachable(page)).toBe(false)
        await expect(
          page.getByRole('complementary', { name: 'Informations de la page' }),
        ).toHaveCount(0)
        // Rien de visible ne dépasse du panneau : les onglets en trop passent dans « Plus ».
        const spill: number = await sheet(page).evaluate((node: Element) =>
          Math.max(
            ...Array.from(node.querySelectorAll('*'))
              .filter(
                (child: Element) =>
                  child.closest('[aria-hidden="true"]') === null &&
                  child.checkVisibility({ visibilityProperty: true }),
              )
              .map((child: Element) => child.getBoundingClientRect().right),
          ),
        )
        expect(spill).toBeLessThanOrEqual(width + 0.5)

        // Le focus reste dans le panneau.
        for (let step = 0; step < 12; step += 1) {
          await page.keyboard.press('Tab')
          const inside: boolean = await sheet(page).evaluate((node: Element) =>
            node.contains(document.activeElement),
          )
          expect(inside).toBe(true)
        }

        await page.keyboard.press('Escape')
        await expect(sheet(page)).toBeHidden()
        await expect(toggle(page)).toBeFocused()
        await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')

        await toggle(page).click()
        await sheet(page).getByRole('button', { name: 'Fermer', exact: true }).click()
        await expect(sheet(page)).toBeHidden()
      })
    })
  }
}

test.describe('panneau de la page à 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('reste à côté du texte, sans fond ni piège de focus', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)
    await toggle(page).click()
    await expect(page.getByRole('complementary', { name: 'Informations de la page' })).toBeVisible()
    await expect(sheet(page)).toHaveCount(0)
    await snap(page, 'page-panel-1280')
  })
})
