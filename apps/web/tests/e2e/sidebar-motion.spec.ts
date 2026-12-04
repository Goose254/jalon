import { type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installProjectsApi } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

type NavShape = { width: number; linkHeight: number }

/** Largeur de la colonne de navigation et hauteur de sa première entrée, à l'instant de la mesure. */
const shapeOf = async (page: Page): Promise<NavShape> =>
  page.evaluate((): NavShape => {
    const nav = document.querySelector('nav[aria-label="Navigation principale"]')
    const link = nav?.querySelector('a[href="/accueil"]')

    return {
      width: nav?.getBoundingClientRect().width ?? 0,
      linkHeight: link?.getBoundingClientRect().height ?? 0,
    }
  })

test.describe('mouvement de la navigation latérale', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("la colonne se replie et s'ouvre en glissant, sans remise en ligne de son contenu", async ({
    page,
  }) => {
    await installProjectsApi(page)
    await page.goto('/projets')
    await expect(page.getByRole('link', { name: 'Accueil' }).first()).toBeVisible()
    const open: NavShape = await shapeOf(page)

    await page.getByRole('button', { name: 'Replier la navigation' }).click()
    await page.waitForTimeout(80)
    const closing: NavShape = await shapeOf(page)
    expect(closing.width).toBeLessThan(open.width)
    expect(closing.width).toBeGreaterThan(44)
    await expect
      .poll(async (): Promise<number> => (await shapeOf(page)).width)
      .toBeLessThanOrEqual(45)

    await page.getByRole('button', { name: 'Déplier la navigation' }).click()
    await page.waitForTimeout(80)
    const opening: NavShape = await shapeOf(page)
    await snap(page, 'sidebar-opening')
    expect(opening.width).toBeGreaterThan(44)
    expect(opening.width).toBeLessThan(open.width)
    expect(opening.linkHeight).toBe(open.linkHeight)
    await expect.poll(async (): Promise<number> => (await shapeOf(page)).width).toBe(open.width)
  })

  test('sous mouvement réduit, la colonne change de largeur aussitôt', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await installProjectsApi(page)
    await page.goto('/projets')
    await page.getByRole('button', { name: 'Replier la navigation' }).click()
    await expect(page.getByRole('button', { name: 'Déplier la navigation' })).toBeVisible()

    expect((await shapeOf(page)).width).toBeLessThanOrEqual(45)
  })
})
