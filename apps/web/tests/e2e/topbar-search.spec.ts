import { type Locator, type Page } from '@playwright/test'

import { installSettingsApi, PROJECT_IDS } from '@tests/e2e/support/settingsApi'
import { expect, test } from '@tests/e2e/support/test'

const FIELDS = `/projets/${PROJECT_IDS.alpha}/parametres/champs`
const crumbs = (page: Page): Locator => page.getByRole('navigation', { name: "Fil d'Ariane" })
const trigger = (page: Page): Locator =>
  page.getByRole('button', { name: 'Rechercher dans les tickets et les pages' })
const field = (page: Page): Locator =>
  page.getByRole('combobox', { name: 'Rechercher dans les tickets et les pages' })

/** Une entrée du fil d'Ariane est coupée quand son contenu dépasse sa boîte. */
const truncated = (page: Page): Promise<boolean[]> =>
  crumbs(page)
    .getByRole('listitem')
    .evaluateAll((items) => items.map((item) => item.scrollWidth > item.clientWidth))

const open = async (page: Page, width: number): Promise<void> => {
  await page.setViewportSize({ width, height: 720 })
  await installSettingsApi(page)
  await page.goto(FIELDS)
  await expect(page.getByRole('heading', { level: 1, name: 'Refonte du portail' })).toBeVisible()
}

test.describe('recherche de la barre du haut', () => {
  test('à 1280 px, le champ se replie en bouton et le fil reste lisible', async ({ page }) => {
    await open(page, 1280)

    await expect(trigger(page)).toBeVisible()
    await expect(trigger(page)).toHaveAttribute(
      'title',
      'Rechercher un ticket ou une page (touche /)',
    )
    await expect(trigger(page)).toHaveAttribute('aria-keyshortcuts', '/')
    await expect(field(page)).toHaveCount(0)
    await expect(crumbs(page).getByRole('listitem')).toHaveText([
      'Projets',
      'Refonte du portail',
      'Paramètres',
      'Champs',
    ])
    expect(await truncated(page)).toEqual([false, false, false, false])
  })

  test("à 1440 px, le champ reste déplié et le fil n'est pas coupé", async ({ page }) => {
    await open(page, 1440)

    await expect(field(page)).toBeVisible()
    await expect(trigger(page)).toHaveCount(0)
    expect(await truncated(page)).toEqual([false, false, false, false])
  })

  test('selon la place de la barre : jamais de fil coupé avec le champ déplié, un seul basculement par sens', async ({
    page,
  }) => {
    await open(page, 1500)
    const sweep = async (widths: number[]): Promise<boolean[]> => {
      const states: boolean[] = []
      for (const width of widths) {
        await page.setViewportSize({ width, height: 720 })
        // La barre se mesure après le redimensionnement.
        await page.waitForTimeout(120)
        const folded = (await trigger(page).count()) === 1
        states.push(folded)
        if (!folded) {
          expect(await truncated(page)).not.toContain(true)
        }
      }

      return states
    }
    const switches = (states: boolean[]): number =>
      states.filter((state, index) => index > 0 && state !== states[index - 1]).length
    const widths = Array.from({ length: 16 }, (_, index) => 1500 - index * 20)

    const down = await sweep(widths)
    const up = await sweep([...widths].reverse())

    expect(down.at(0)).toBe(false)
    expect(down.at(-1)).toBe(true)
    expect(switches(down)).toBe(1)
    expect(switches(up)).toBe(1)
  })

  test("le fil ne se coupe qu'une fois le champ replié, les entrées du milieu d'abord", async ({
    page,
  }) => {
    await open(page, 960)

    await expect(trigger(page)).toBeVisible()
    const cut = await truncated(page)
    expect(cut[0]).toBe(false)
    expect(cut.at(-1)).toBe(false)
    expect(cut.slice(1, -1)).toContain(true)
  })

  test('le bouton ouvre le champ au clavier, Échap le referme et rend le focus au bouton', async ({
    page,
  }) => {
    await open(page, 1280)

    await trigger(page).focus()
    await page.keyboard.press('Enter')
    await expect(field(page)).toBeFocused()
    await page.keyboard.type('conn')
    await expect(field(page)).toHaveValue('conn')

    await page.keyboard.press('Escape')
    await expect(field(page)).toHaveCount(0)
    await expect(trigger(page)).toBeFocused()
  })

  test('la touche / ouvre le champ replié, avec le focus dedans', async ({ page }) => {
    await open(page, 1280)

    await page.keyboard.press('/')

    await expect(field(page)).toBeFocused()
    await expect(field(page)).toHaveValue('')
  })

  test('le champ ouvert recouvre la barre sans la décaler', async ({ page }) => {
    await open(page, 1280)
    const before = await crumbs(page).boundingBox()

    await trigger(page).click()
    await expect(field(page)).toBeFocused()

    expect(await crumbs(page).boundingBox()).toEqual(before)
    const box = (await field(page).boundingBox())!
    expect(box.width).toBeGreaterThan(300)
  })
})
