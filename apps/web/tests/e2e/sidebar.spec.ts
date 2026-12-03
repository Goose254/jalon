import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installProjectsApi } from '@tests/e2e/support/projectsApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation principale' })
const opener = (page: Page) => page.getByRole('button', { name: 'Ouvrir la navigation' })
const scrim = (page: Page) => page.locator('[class*="scrim"]')

type Metrics = {
  nav: { x: number; width: number }
  logo: { x: number; y: number; width: number; height: number }
  label: { x: number; y: number; height: number; fontSize: string }
  item: { x: number; y: number; width: number; height: number }
  itemStyle: { padding: string; gap: string; radius: string; fontSize: string }
}

/** Boîtes et styles de la navigation, de la marque, du titre de groupe et de la première entrée. */
const metrics = async (page: Page): Promise<Metrics> => {
  const box = async (locator: Locator) => {
    const found = (await locator.boundingBox())!

    return {
      x: Math.round(found.x),
      y: Math.round(found.y),
      width: Math.round(found.width),
      height: Math.round(found.height),
    }
  }
  const style = (locator: Locator, names: string[]) =>
    locator.evaluate(
      (element, keys) =>
        Object.fromEntries(
          keys.map((key) => [key, getComputedStyle(element).getPropertyValue(key)]),
        ),
      names,
    )
  const navBox = await box(nav(page))
  const label = nav(page).getByText('Espace de travail')
  const item = nav(page).getByRole('link', { name: 'Accueil', exact: true }).first()
  const labelBox = await box(label)
  const itemStyle = await style(item, ['padding', 'gap', 'border-radius', 'font-size'])

  return {
    nav: { x: navBox.x, width: navBox.width },
    logo: await box(nav(page).locator('svg').first()),
    label: {
      x: labelBox.x,
      y: labelBox.y,
      height: labelBox.height,
      fontSize: (await style(label, ['font-size']))['font-size']!,
    },
    item: await box(item),
    itemStyle: {
      padding: itemStyle['padding']!,
      gap: itemStyle['gap']!,
      radius: itemStyle['border-radius']!,
      fontSize: itemStyle['font-size']!,
    },
  }
}

test.describe('une seule navigation latérale à 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('les projets et un espace documentaire ont la même navigation : largeur, marque, titres et entrées', async ({
    page,
  }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await page.goto('/projets')
    await expect(page.getByRole('heading', { level: 1, name: 'Projets' })).toBeVisible()
    const projects: Metrics = await metrics(page)
    await snap(page, 'sidebar-projects')

    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)
    await expect(nav(page).getByRole('tree', { name: 'Arbre des pages' })).toBeVisible()
    const docs: Metrics = await metrics(page)
    await snap(page, 'sidebar-docs')

    expect(docs).toEqual(projects)
    expect(projects.item.height).toBe(42)
  })

  test("les lignes de l'arbre ont la hauteur, le rayon et le texte des entrées", async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)

    const item = nav(page).getByRole('link', { name: 'Accueil' }).first()
    const row = nav(page)
      .getByRole('tree', { name: 'Arbre des pages' })
      .getByRole('treeitem')
      .first()
    const height = async (locator: Locator): Promise<number> =>
      Math.round((await locator.boundingBox())!.height)
    expect(await height(row.locator(':scope > div').first())).toBe(await height(item))
  })

  test('la largeur choisie et le repli valent hors des documents comme dedans', async ({
    page,
  }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)
    const separator = page.getByRole('separator', { name: 'Largeur de la navigation' })
    await separator.focus()
    await page.keyboard.press('ArrowRight')
    const widened: number = Math.round((await nav(page).boundingBox())!.width)

    await page.goto('/projets')
    expect(Math.round((await nav(page).boundingBox())!.width)).toBe(widened)
    await page.getByRole('button', { name: 'Replier la navigation' }).click()
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)
    await expect(page.getByRole('button', { name: 'Déplier la navigation' })).toBeVisible()
  })
})

/** Le tiroir, tel qu'il doit se comporter partout : fermé au départ, piège le focus, se ferme et rend le focus. */
const drawerBehaves = async (page: Page, path: string): Promise<void> => {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await expect(nav(page)).toBeHidden()

  await opener(page).click()
  await expect(nav(page)).toBeVisible()
  await expect(nav(page).getByRole('button', { name: 'Fermer' })).toBeFocused()
  const locked: string = await page
    .locator('main#contenu')
    .evaluate((main) => getComputedStyle(main).overflowY)
  expect(locked).toBe('hidden')
  // Le focus reste dans le tiroir : un retour arrière depuis son premier élément ne sort pas.
  await page.keyboard.press('Shift+Tab')
  expect(await nav(page).evaluate((element) => element.contains(document.activeElement))).toBe(true)

  await page.keyboard.press('Escape')
  await expect(nav(page)).toBeHidden()
  await expect(opener(page)).toBeFocused()

  await opener(page).click()
  await expect(nav(page)).toBeVisible()
  const viewport = page.viewportSize()!
  await scrim(page).click({ position: { x: viewport.width - 10, y: viewport.height / 2 } })
  await expect(nav(page)).toBeHidden()

  await opener(page).click()
  await nav(page).getByRole('link', { name: 'Mes tickets' }).click()
  await expect(page).toHaveURL(/\/mes-tickets/)
  await expect(nav(page)).toBeHidden()
}

test.describe('tiroir à 390 px, documents compris', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('dans les projets', async ({ page }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await drawerBehaves(page, '/projets')
  })

  test('dans un espace documentaire', async ({ page }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await drawerBehaves(page, `/espaces/WIKI/pages/${PAGE_IDS.install}`)
  })
})

test.describe("téléphone tenu à l'horizontale", () => {
  test.use({ viewport: { width: 932, height: 430 }, hasTouch: true, isMobile: true })

  test('la navigation reste un tiroir dans un espace documentaire', async ({ page }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)
    await expect(nav(page)).toBeHidden()
    await expect(opener(page)).toBeVisible()
    await snap(page, 'sidebar-landscape-phone')
  })
})
