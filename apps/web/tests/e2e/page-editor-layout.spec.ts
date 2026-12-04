import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { edgesOf, editor, openFilledPage } from '@tests/e2e/support/pageEditor'
import { expect, test } from '@tests/e2e/support/test'

const nav = (page: Page): Locator => page.getByRole('navigation', { name: 'Navigation principale' })
const slim = (page: Page): Locator => page.locator('header[class*="slimBar"]')
const fullWidth = (page: Page): Locator =>
  slim(page).getByRole('button', { name: 'Texte en pleine largeur' })
const panelButton = (page: Page): Locator =>
  slim(page).getByRole('button', { name: 'Panneau de la page' })
const focusButton = (page: Page): Locator =>
  slim(page).getByRole('button', { name: 'Mode concentration' })
const panel = (page: Page): Locator =>
  page.getByRole('complementary', { name: 'Informations de la page' })
const pressed = async (button: Locator): Promise<string | null> =>
  button.getAttribute('aria-pressed')

test.describe('éditeur de page : alignement du texte et de ses blocs', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('paragraphes, titres, listes, images, tableaux et encadrés partagent les bords de la colonne', async ({
    page,
  }) => {
    await openFilledPage(page)
    const area: Locator = editor(page)
    await snap(page, 'item2-editor-default')

    const column = await edgesOf(area)
    for (const selector of [
      ':scope > h1',
      ':scope > p',
      'ul',
      'img',
      'table',
      'div[data-callout]',
    ]) {
      const edges = await edgesOf(area.locator(selector))
      expect(edges.left, `${selector} à gauche`).toBe(column.left)
      expect(edges.right, `${selector} à droite`).toBeLessThanOrEqual(column.right)
    }
    // Le texte est aligné à gauche, la colonne est centrée dans la surface d'écriture.
    expect(
      await area
        .locator(':scope > p')
        .first()
        .evaluate((n: Element) => getComputedStyle(n).textAlign),
    ).toMatch(/^(start|left)$/)
    const surface = await edgesOf(page.locator('[class*="docMain"]'))
    expect(
      Math.abs(column.left - surface.left - (surface.right - column.right)),
    ).toBeLessThanOrEqual(32)
    // En mode colonne, le tableau ne dépasse pas la mesure du texte.
    expect(column.right - column.left).toBeLessThanOrEqual(46 * 16 + 1)
  })

  test('en pleine largeur la colonne remplit la surface, images et tableaux restent dedans', async ({
    page,
  }) => {
    await openFilledPage(page)
    await fullWidth(page).click()
    const area: Locator = editor(page)
    await snap(page, 'item2-editor-fullwidth')

    const column = await edgesOf(area)
    expect(column.right - column.left).toBeGreaterThan(46 * 16 + 40)
    for (const selector of [':scope > p', 'img', 'table']) {
      expect((await edgesOf(area.locator(selector))).left).toBe(column.left)
    }
    expect((await edgesOf(area.locator('table'))).right).toBeLessThanOrEqual(column.right)
  })
})

test.describe('éditeur de page : le focus', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  const frameStyle = (page: Page): Promise<{ outline: string; border: string }> =>
    editor(page)
      .locator('xpath=ancestor::div[contains(@class,"frame")][1]')
      .evaluate((node: Element) => {
        const style = getComputedStyle(node)

        return {
          outline: `${style.outlineStyle} ${style.outlineWidth}`,
          border: style.borderTopColor,
        }
      })

  const accent = (page: Page): Promise<string> =>
    page.evaluate(() => {
      const probe = document.createElement('i')
      probe.style.color = 'var(--jl-accent)'
      document.body.append(probe)
      const color = getComputedStyle(probe).color
      probe.remove()

      return color
    })

  test('un clic dans le contenu ne dessine ni anneau ni bordure vermillon autour du cadre', async ({
    page,
  }) => {
    await openFilledPage(page)
    await editor(page).locator(':scope > p').first().click()
    // Le cadre se transforme en un court instant : on laisse sa couleur finale se poser avant de la lire.
    await page.waitForTimeout(400)

    const style = await frameStyle(page)
    expect(style.outline).toMatch(/^none|0px$/)
    expect(style.border).not.toBe(await accent(page))
    await snap(page, 'item2-editor-clicked')
  })

  test("au clavier seul, la zone d'écriture focalisée est marquée d'une bordure vermillon", async ({
    page,
  }) => {
    await openFilledPage(page)
    await page.getByRole('button', { name: 'Gras' }).first().focus()
    for (let step = 0; step < 40; step += 1) {
      if (await editor(page).evaluate((node: Element) => node === document.activeElement)) {
        break
      }
      await page.keyboard.press('Tab')
    }
    await expect(editor(page)).toBeFocused()

    // La bordure se transforme en un court instant : on attend sa couleur finale.
    await expect.poll(async () => (await frameStyle(page)).border).toBe(await accent(page))
    expect((await frameStyle(page)).outline).toMatch(/^none|0px$/)
    await snap(page, 'item2-editor-keyboard-focus')
  })

  test("un bouton de la barre d'outils garde son anneau au clavier", async ({ page }) => {
    await openFilledPage(page)
    await page.getByRole('button', { name: 'Gras' }).first().focus()
    await page.keyboard.press('Tab')
    const ring: string = await page
      .locator(':focus-visible')
      .first()
      .evaluate((node: Element) => getComputedStyle(node).outlineStyle)
    expect(ring).toBe('solid')
  })
})

test.describe('éditeur de page : les trois boutons de vue', () => {
  test.use({ viewport: { width: 1600, height: 900 } })

  test("chaque bouton dit ce qu'il fera, porte aria-pressed et ne touche pas aux autres", async ({
    page,
  }) => {
    await openFilledPage(page)
    for (const button of [fullWidth(page), panelButton(page), focusButton(page)]) {
      expect(await pressed(button)).toBe('false')
      expect(await button.getAttribute('title')).toBeTruthy()
    }
    await expect(fullWidth(page)).toHaveAttribute('title', 'Étendre le texte à toute la largeur')

    await panelButton(page).click()
    await expect(panel(page)).toBeVisible()
    expect(await pressed(panelButton(page))).toBe('true')
    expect(await pressed(fullWidth(page))).toBe('false')
    expect(await pressed(focusButton(page))).toBe('false')
    await expect(panelButton(page)).toHaveAttribute('title', 'Fermer le panneau de la page')

    await fullWidth(page).click()
    expect(await pressed(fullWidth(page))).toBe('true')
    expect(await pressed(panelButton(page))).toBe('true')
    await expect(panel(page)).toBeVisible()
    await expect(fullWidth(page)).toHaveAttribute('title', 'Revenir à la colonne de lecture')
    await snap(page, 'item2-editor-fullwidth-panel')
  })

  test('« pleine largeur » ne change que la mesure : le texte ne saute pas verticalement', async ({
    page,
  }) => {
    await openFilledPage(page)
    const top = (): Promise<number> =>
      editor(page)
        .locator('h1')
        .evaluate((node: Element) => Math.round(node.getBoundingClientRect().top))
    const before: number = await top()
    await fullWidth(page).click()
    expect(await top()).toBe(before)
    expect(await pressed(panelButton(page))).toBe('false')
  })

  test('le panneau retient son onglet, et rétrécit la page seulement quand la place le permet', async ({
    page,
  }) => {
    await openFilledPage(page)
    const widthOf = async (): Promise<number> =>
      Math.round((await edgesOf(page.locator('[class*="docMain"]'))).right) -
      Math.round((await edgesOf(page.locator('[class*="docMain"]'))).left)
    const wide: number = await widthOf()

    await panelButton(page).click()
    await panel(page).getByRole('tab', { name: 'Pièces jointes' }).click()
    expect(await widthOf()).toBeLessThan(wide)
    await panelButton(page).click()
    await expect(panel(page)).toHaveCount(0)
    expect(await widthOf()).toBe(wide)
    await panelButton(page).click()
    await expect(panel(page).getByRole('tab', { name: 'Pièces jointes' })).toHaveAttribute(
      'aria-selected',
      'true',
    )

    await page.setViewportSize({ width: 1100, height: 900 })
    const narrow: number = await widthOf()
    await panelButton(page).click()
    await panelButton(page).click()
    await expect(panel(page)).toBeVisible()
    expect(await widthOf()).toBe(narrow)
    const side = (await panel(page).boundingBox())!
    const main = (await page.locator('[class*="docMain"]').boundingBox())!
    expect(side.x).toBeLessThan(main.x + main.width)
  })

  test('le mode concentration masque la coque, ferme le panneau, et restitue tout à la sortie', async ({
    page,
  }) => {
    await openFilledPage(page)
    await page.getByRole('button', { name: 'Replier la navigation' }).click()
    await panelButton(page).click()
    await fullWidth(page).click()
    // La colonne glisse en se repliant : on attend la fin du mouvement avant de mesurer le rail.
    await expect(page.locator('[data-nav-moving]')).toHaveCount(0)
    const railWidth: number = (await nav(page).boundingBox())!.width

    await focusButton(page).click()
    await expect(nav(page)).toBeHidden()
    await expect(page.locator('header[class*="topbar"]')).toBeHidden()
    await expect(slim(page)).toBeVisible()
    await expect(panel(page)).toHaveCount(0)
    expect(await pressed(focusButton(page))).toBe('true')
    await snap(page, 'item2-editor-focus')

    await page.keyboard.press('Escape')
    await expect(nav(page)).toBeVisible()
    expect((await nav(page).boundingBox())!.width).toBe(railWidth)
    await expect(panel(page)).toBeVisible()
    expect(await pressed(fullWidth(page))).toBe('true')
    expect(await pressed(focusButton(page))).toBe('false')

    await focusButton(page).click()
    await expect(nav(page)).toBeHidden()
    await focusButton(page).click()
    await expect(nav(page)).toBeVisible()
    await expect(panel(page)).toBeVisible()
  })
})
