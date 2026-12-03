import { type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { RESPONSIVE_SCREENS } from '@tests/e2e/support/responsiveScreens'
import { expect, test } from '@tests/e2e/support/test'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation principale' })
const opener = (page: Page) => page.getByRole('button', { name: 'Ouvrir la navigation' })

/** Captures de la zone principale, de haut en bas, une par hauteur de fenêtre (trois au plus). */
const snapAll = async (page: Page, name: string): Promise<void> => {
  await snap(page, name)
  for (const step of [1, 2]) {
    const moved: boolean = await page.evaluate((index: number) => {
      const main = document.getElementById('contenu')
      if (main === null || main.scrollHeight <= main.clientHeight * index) {
        return false
      }
      main.scrollTop = main.clientHeight * index * 0.9

      return true
    }, step)
    if (!moved) {
      break
    }
    await snap(page, `${name}-${step + 1}`)
  }
  await page.evaluate(() => document.getElementById('contenu')?.scrollTo(0, 0))
}

/**
 * Débordement horizontal, en pixels : celui de la page entière et celui de la zone principale, qui défile en elle-même.
 * Zéro quand rien ne dépasse.
 */
const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const main = document.getElementById('contenu')

    return Math.max(
      document.documentElement.scrollWidth - window.innerWidth,
      main === null ? 0 : main.scrollWidth - main.clientWidth,
    )
  })

for (const width of [360, 768, 1024]) {
  test.describe(`écrans à ${width} px`, () => {
    test.use({ viewport: { width, height: width < 768 ? 780 : 900 } })

    for (const screen of RESPONSIVE_SCREENS) {
      test(`${screen.name} tient dans la largeur`, async ({ page }) => {
        await screen.install(page)
        await page.goto(screen.path)
        await expect(page.getByRole('heading', { level: screen.level ?? 1 }).first()).toBeVisible()
        // Les animations d'entrée finies, la capture montre l'état stable.
        await page.waitForTimeout(400)
        await snapAll(page, `${width}-${screen.name}`)
        expect(await overflow(page), screen.path).toBeLessThanOrEqual(0)

        if (screen.public === true || width > 768) {
          return
        }
        await expect(nav(page)).toBeHidden()
        await opener(page).click()
        await expect(nav(page)).toBeVisible()
        await expect(nav(page).getByRole('button', { name: 'Fermer' })).toBeFocused()
        await page.keyboard.press('Escape')
        await expect(nav(page)).toBeHidden()
        await expect(opener(page)).toBeFocused()
      })
    }
  })
}
