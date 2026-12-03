import { type Locator, type Page } from '@playwright/test'

import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSettingsApi } from '@tests/e2e/support/settingsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens } from '@tests/e2e/support/ticketsApi'

const TICKETS = `/projets/${PROJECT_IDS.alpha}/tickets`
const FIELDS = `/projets/${PROJECT_IDS.alpha}/parametres/champs`

const headers = (page: Page): Promise<string[]> =>
  page.getByRole('table', { name: 'Tickets du projet' }).getByRole('columnheader').allTextContents()

/** Le cadre du tableau défile quand son contenu est plus large que lui. */
const scrolls = (table: Locator): Promise<boolean> =>
  table.evaluate((element) => {
    const frame = element.parentElement!

    return frame.scrollWidth > frame.clientWidth
  })

const open = async (page: Page, width: number): Promise<Locator> => {
  await page.setViewportSize({ width, height: 800 })
  await installPlanningScreens(page)
  await page.goto(TICKETS)
  const table = page.getByRole('table', { name: 'Tickets du projet' })
  await expect(table).toBeVisible()

  return table
}

test.describe('tableau des tickets selon la largeur de son cadre', () => {
  test('à 1280 px, il tient sans défiler : points et version retirés, le titre prend le reste', async ({
    page,
  }) => {
    const table = await open(page, 1280)

    expect(await headers(page)).toEqual([
      '',
      'Clé',
      'Type',
      'Titre',
      'Statut',
      'Priorité',
      'Responsable',
      'Modifié',
    ])
    expect(await scrolls(table)).toBe(false)
  })

  test('à 1360 px la version revient, à 1920 px les points aussi', async ({ page }) => {
    const table = await open(page, 1360)
    expect(await headers(page)).toContain('Version')
    expect(await headers(page)).not.toContain('Points')
    expect(await scrolls(table)).toBe(false)

    await page.setViewportSize({ width: 1920, height: 800 })
    await expect.poll(() => headers(page)).toContain('Points')
    expect(await scrolls(table)).toBe(false)
  })

  test('plus étroit encore, la date de modification part à son tour, sans défilement', async ({
    page,
  }) => {
    const table = await open(page, 1100)

    expect(await headers(page)).toEqual([
      '',
      'Clé',
      'Type',
      'Titre',
      'Statut',
      'Priorité',
      'Responsable',
    ])
    expect(await scrolls(table)).toBe(false)
  })

  test('le titre se coupe sur une ligne et garde son texte entier en infobulle', async ({
    page,
  }) => {
    const long = `${'Refonte complète du parcours de connexion et de récupération '.repeat(4)}fin`
    await page.setViewportSize({ width: 1280, height: 800 })
    const state = await installPlanningScreens(page)
    state.tickets.issues[0]!.title = long
    await page.goto(TICKETS)

    const link = page.getByRole('link', { name: long })
    await expect(link).toHaveAttribute('title', long)
    const cell = link.locator('xpath=ancestor::td')
    expect(await cell.evaluate((td) => td.scrollWidth > td.clientWidth)).toBe(true)
    const row = (await cell.locator('xpath=ancestor::tr').boundingBox())!
    expect(row.height).toBeLessThan(80)
    expect(await scrolls(page.getByRole('table', { name: 'Tickets du projet' }))).toBe(false)
  })

  test("resserre les marges des cellules d'un cran quand une colonne est retirée", async ({
    page,
  }) => {
    await open(page, 1920)
    const padding = (): Promise<number> =>
      page
        .getByRole('table', { name: 'Tickets du projet' })
        .getByRole('cell')
        // La première cellule est la case de sélection, aux marges fixes.
        .nth(1)
        .evaluate((cell) => parseFloat(getComputedStyle(cell).paddingLeft))
    const wide = await padding()

    await page.setViewportSize({ width: 1280, height: 800 })
    await expect.poll(padding).toBeLessThan(wide)
  })
})

test.describe('actions empilées dans une cellule', () => {
  test('à 1280 px, les boutons gardent le remplissage vertical de la cellule et un écart régulier', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await installSettingsApi(page)
    await page.goto(FIELDS)
    const row = page
      .getByRole('table', { name: 'Champs personnalisés du projet' })
      .getByRole('row')
      .nth(1)
    await expect(row).toBeVisible()

    const cell = row.getByRole('cell').last()
    const buttons = await cell.getByRole('button').all()
    const boxes = await Promise.all(buttons.map((button) => button.boundingBox()))
    const cellBox = (await cell.boundingBox())!
    const padding = await cell.evaluate((element) => {
      const style = getComputedStyle(element)

      return { top: parseFloat(style.paddingTop), bottom: parseFloat(style.paddingBottom) }
    })

    // Les boutons s'empilent bien à cette largeur.
    expect(new Set(boxes.map((box) => Math.round(box!.y))).size).toBe(boxes.length)
    expect(padding.top).toBeGreaterThanOrEqual(8)
    expect(padding.bottom).toBeGreaterThanOrEqual(8)
    expect(boxes[0]!.y - cellBox.y).toBeGreaterThanOrEqual(padding.top - 1)
    const last = boxes.at(-1)!
    expect(cellBox.y + cellBox.height - (last.y + last.height)).toBeGreaterThanOrEqual(
      padding.bottom - 1,
    )
    const gaps = boxes
      .slice(1)
      .map((box, index) => box!.y - (boxes[index]!.y + boxes[index]!.height))
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(4)
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1)
  })

  test('toute cellule de tableau a un remplissage vertical, par exemple la liste des projets', async ({
    page,
  }) => {
    await installProjectsApi(page)
    await page.goto('/projets')

    const cell = page.getByRole('table', { name: 'Projets' }).getByRole('cell').first()
    expect(
      await cell.evaluate((element) => parseFloat(getComputedStyle(element).paddingTop)),
    ).toBeGreaterThan(0)
  })
})
