import { type Locator, type Page } from '@playwright/test'

import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS } from '@tests/e2e/support/spacesData'
import { expect } from '@tests/e2e/support/test'

export const OPEN_PAGE = `/espaces/WIKI/pages/${PAGE_IDS.install}`

/** Image de 800 x 400 servie pour toute pièce jointe de page : une vraie largeur à comparer à la colonne. */
const IMAGE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="#4a68a8"/></svg>'

export const editor = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Contenu de la page' })

/** Ouvre la page de test et y compose un titre, deux paragraphes, une liste, une image, un tableau et un encadré. */
export const openFilledPage = async (page: Page): Promise<void> => {
  await installSpacesApi(page)
  await page.route(/\/api\/pages\/[^/]+\/attachments\/[^/]+\/image/, (route) =>
    route.fulfill({ status: 200, contentType: 'image/svg+xml', body: IMAGE_SVG }),
  )
  await page.goto(OPEN_PAGE)
  const area: Locator = editor(page)
  await expect(area).toBeVisible()
  await expect(area).toHaveAttribute('contenteditable', 'true')
  await area.click()
  await page.keyboard.type('# Titre de la page')
  await page.keyboard.press('Enter')
  await page.keyboard.type(
    'Premier paragraphe de la page, assez long pour que sa ligne soit repérable.',
  )
  await page.keyboard.press('Enter')
  await page.keyboard.type('Deuxième paragraphe, hors encadré.')
  await page.keyboard.press('Enter')
  await page.keyboard.type('- Premier point')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.locator('input[type=file][aria-label="Insérer une image"]').setInputFiles({
    name: 'schema.png',
    mimeType: 'image/png',
    buffer: Buffer.from('x'),
  })
  await expect(area.locator('img')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Tableau', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Insérer un tableau' }).click()
  await expect(area.locator('table')).toHaveCount(1)
  // L'encadré enveloppe le premier paragraphe, en place.
  await area.locator('p').first().click()
  await page.getByRole('button', { name: 'Encadré', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Information' }).click()
  await expect(area.locator('div[data-callout]')).toHaveCount(1)
  // La commande rend le focus à la zone d'écriture à l'image suivante, et le menu se referme : on attend que le focus
  // soit posé avant de rendre la main, sinon il reprend la place d'un focus donné par le test.
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(area).toBeFocused()
  await page.evaluate(
    (): Promise<void> =>
      new Promise<void>((resolve: () => void): void => {
        requestAnimationFrame((): void => void requestAnimationFrame((): void => resolve()))
      }),
  )
}

/** Bords gauche et droit d'un élément, en pixels entiers. */
export const edgesOf = (locator: Locator): Promise<{ left: number; right: number }> =>
  locator.first().evaluate((node: Element) => {
    const box = node.getBoundingClientRect()

    return { left: Math.round(box.left), right: Math.round(box.right) }
  })
