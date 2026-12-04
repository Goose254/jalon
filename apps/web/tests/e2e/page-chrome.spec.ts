import { type Page } from '@playwright/test'

import { mockAccountApi } from '@tests/e2e/support/accountApi'
import { snap } from '@tests/e2e/support/evidence'
import { OPEN_PAGE } from '@tests/e2e/support/pageEditor'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { expect, test } from '@tests/e2e/support/test'

type Box = { top: number; bottom: number; left: number }

/** Boîte d'un élément, arrondie au dixième de pixel. */
const boxOf = async (page: Page, selector: string): Promise<Box> =>
  page
    .locator(selector)
    .first()
    .evaluate((node: Element): Box => {
      const rect = node.getBoundingClientRect()

      return { top: rect.top, bottom: rect.bottom, left: rect.left }
    })

const middle = (box: Box): number => (box.top + box.bottom) / 2

test.describe('habillage commun des pages', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("le nom et l'avatar du dernier auteur restent centrés sur leur phrase", async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(OPEN_PAGE)
    const meta = page.locator('header [class*="slimMeta"]')
    await expect(meta).toContainText('Ada Admin')
    // Les boîtes de glyphes de la phrase et du nom : égales quand les deux partagent la même ligne de base.
    const [sentence, name]: [Box, Box] = await meta.evaluate((node: Element): [Box, Box] => {
      const glyphs = (text: Node | null | undefined): Box => {
        const range = document.createRange()
        range.selectNodeContents(text as Node)
        const rect = range.getBoundingClientRect()

        return { top: rect.top, bottom: rect.bottom, left: rect.left }
      }

      return [
        glyphs(node.firstChild),
        glyphs(node.querySelector('[class*="actor"] > span:last-child')?.firstChild),
      ]
    })
    const avatar = await boxOf(page, 'header [class*="slimMeta"] [data-avatar-size]')
    await snap(page, 'page-meta-alignment')

    expect(Math.abs(name.top - sentence.top)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(name.bottom - sentence.bottom)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(middle(avatar) - middle(sentence))).toBeLessThanOrEqual(1.5)
  })

  test('un document commence au même retrait que les autres pages', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto('/espaces')
    await expect(page.locator('main h1')).toBeVisible()
    const heading = await boxOf(page, 'main h1')
    const main = await boxOf(page, 'main')
    await page.goto(OPEN_PAGE)
    await expect(page.locator('main header').first()).toBeVisible()
    const bar = await boxOf(page, 'main header')
    const docMain = await boxOf(page, 'main')

    expect(Math.abs(bar.left - docMain.left - (heading.left - main.left))).toBeLessThanOrEqual(1)
    expect(Math.abs(bar.top - docMain.top - (heading.top - main.top))).toBeLessThanOrEqual(1)
  })

  test("changer de section du compte n'anime que la section", async ({ page }) => {
    await mockAccountApi(page)
    await page.goto('/compte/profil')
    await expect(page.getByRole('heading', { name: 'Mon compte', level: 1 })).toBeVisible()
    // Une marque posée sur l'en-tête survit au changement de section si la page n'est pas remontée.
    await page.locator('main h1').evaluate((node: Element): void => {
      node.setAttribute('data-kept', 'true')
    })
    await page
      .getByRole('navigation', { name: 'Sections du compte' })
      .getByRole('link', { name: 'Sécurité' })
      .click()
    await expect(page.getByRole('heading', { name: 'Mot de passe', level: 2 })).toBeVisible()

    await expect(page.locator('main h1')).toHaveAttribute('data-kept', 'true')
    const animated: string[] = await page.evaluate((): string[] =>
      document
        .getAnimations()
        .map((animation: Animation): string =>
          animation instanceof CSSAnimation ? animation.animationName : '',
        ),
    )
    expect(animated).not.toContain('jl-rise')
  })
})
