import { type Locator, type Page } from '@playwright/test'

import {
  EPIC_TICKET,
  EPICS,
  installBoardAndEpic,
  mirrorToReleases,
  noPageOverflow,
  shoot,
} from '@tests/e2e/support/epicColorScreens'
import { snap } from '@tests/e2e/support/evidence'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import type { ReleasesApiState } from '@tests/e2e/support/releasesApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens } from '@tests/e2e/support/ticketsApi'

const ALPHA = PROJECT_IDS.alpha

/** Les douze couleurs d'un epic, dans l'ordre des sélecteurs. */
const PALETTE = [
  'accent',
  'info',
  'ok',
  'warn',
  'danger',
  'neutral',
  'orange',
  'olive',
  'teal',
  'sky',
  'violet',
  'magenta',
] as const

/** Remplace les epics du faux serveur par douze epics, un par couleur, après l'epic sans couleur ALP-1. */
const twelveEpics = (releases: ReleasesApiState): void => {
  const [first, , blank] = releases.epics
  releases.epics = [
    first!,
    ...PALETTE.map((color: string, index: number) => ({
      ...blank!,
      id: `80000000-0000-4000-8000-0000000001${String(index).padStart(2, '0')}`,
      key: `ALP-${100 + index}`,
      number: 100 + index,
      title: `Epic ${color}`,
      epicColor: color,
    })),
  ]
}

/** Les positions verticales distinctes des pastilles d'une grille, avec le nombre de pastilles par ligne. */
const rowsOf = async (group: Locator): Promise<number[]> => {
  const tops: number[] = await group
    .getByRole('radio')
    .evaluateAll((radios: Element[]) =>
      radios.map((radio: Element) => Math.round(radio.getBoundingClientRect().top)),
    )

  return [...new Set(tops)].map((top: number) => tops.filter((value) => value === top).length)
}

const ticketGrid = (page: Page): Locator => page.getByRole('radiogroup', { name: 'Couleur' })

test.describe("palette d'un epic", () => {
  test('douze pastilles distinctes, dans les deux thèmes', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1500 })
    const { releases } = await installPlanningScreens(page)
    twelveEpics(releases)
    await page.goto(EPICS)
    const table = page.getByRole('table', { name: 'Epics du projet' })
    await expect(table.locator('[data-epic-color]')).toHaveCount(12)

    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      await page.waitForTimeout(300)
      const pairs: string[] = await table
        .locator('[data-epic-color]')
        .evaluateAll((badges: Element[]) =>
          badges.map((badge: Element) => {
            const style = getComputedStyle(badge)

            return `${style.color} ${style.backgroundColor}`
          }),
        )
      expect(new Set(pairs).size).toBe(12)
      await snap(page, `palette-badges-${theme}`)
    }
  })

  test('le tableau des epics ouvre la grille dans une fenêtre ; un choix enregistre et rend le focus', async ({
    page,
  }) => {
    const { tickets, releases } = await installPlanningScreens(page)
    await mirrorToReleases(page, releases)
    await page.goto(EPICS)
    const row = page.getByRole('row').filter({ hasText: 'ALP-1' })
    const button = row.getByRole('button', { name: "Couleur de l'epic ALP-1" })
    await expect(row.getByRole('radiogroup')).toHaveCount(0)

    await button.click()
    const grid = page.getByRole('radiogroup', { name: 'Couleur de ALP-1' })
    await expect(grid.getByRole('radio')).toHaveCount(13)
    expect(await rowsOf(grid)).toEqual([7, 6])
    await snap(page, 'palette-popover-light')
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.waitForTimeout(300)
    await snap(page, 'palette-popover-dark')
    await page.emulateMedia({ colorScheme: 'light' })

    await grid.getByRole('radio', { name: 'Sarcelle' }).click()

    await expect(grid).toHaveCount(0)
    await expect(button).toBeFocused()
    await expect(page).toHaveURL(new RegExp(`${EPICS}$`))
    expect(tickets.sent[`PATCH /projects/${ALPHA}/issues/1`]).toEqual([
      { epicColor: 'teal', version: 1 },
    ])
    await expect(row.locator('[data-epic]')).toHaveAttribute('data-epic-color', 'teal')
    await expect(button).toHaveAttribute('title', 'Sarcelle')
  })

  test('Échap ferme la fenêtre sans rien écrire et rend le focus au bouton', async ({ page }) => {
    const { tickets } = await installPlanningScreens(page)
    await page.goto(EPICS)
    const button = page
      .getByRole('row')
      .filter({ hasText: 'ALP-20' })
      .getByRole('button', { name: "Couleur de l'epic ALP-20" })

    await button.focus()
    await page.keyboard.press('Enter')
    const grid = page.getByRole('radiogroup', { name: 'Couleur de ALP-20' })
    await expect(grid.getByRole('radio', { name: 'Bleu', exact: true })).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Escape')

    await expect(grid).toHaveCount(0)
    await expect(button).toBeFocused()
    await expect(page).toHaveURL(new RegExp(`${EPICS}$`))
    expect(tickets.sent[`PATCH /projects/${ALPHA}/issues/20`]).toBeUndefined()
  })

  for (const [width, theme] of [
    [1280, 'light'],
    [1280, 'dark'],
    [360, 'light'],
    [360, 'dark'],
  ] as const) {
    test(`la grille de la fiche d'un epic, à ${width} px en thème ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.emulateMedia({ colorScheme: theme })
      await installBoardAndEpic(page)
      await page.goto(EPIC_TICKET)

      await expect(ticketGrid(page).getByRole('radio')).toHaveCount(13)
      expect(await rowsOf(ticketGrid(page))).toEqual([7, 6])
      await noPageOverflow(page)
      await shoot(page, ticketGrid(page), `palette-ticket-${width}-${theme}`)
    })
  }

  test('la grille du dialogue de création, sans pastille isolée', async ({ page }) => {
    await installPlanningScreens(page)
    await page.goto(`/projets/${ALPHA}/tickets`)
    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await dialog.getByLabel('Type').selectOption({ label: 'Epic' })

    const grid = dialog.getByRole('radiogroup', { name: 'Couleur' })
    await expect(grid.getByRole('radio')).toHaveCount(13)
    expect(await rowsOf(grid)).toEqual([7, 6])
    await shoot(page, grid, 'palette-create-light')
  })

  test("un epic créé avec une couleur l'envoie au serveur ; un autre type n'en propose pas", async ({
    page,
  }) => {
    const state = await installPlanningScreens(page)
    await page.goto(`/projets/${ALPHA}/tickets`)
    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await expect(dialog.getByRole('radiogroup', { name: 'Couleur' })).toHaveCount(0)

    await dialog.getByLabel('Type').selectOption({ label: 'Epic' })
    await dialog.getByRole('radio', { name: 'Sarcelle' }).click()
    await dialog.getByLabel('Titre (obligatoire)').fill('Refonte des exports')
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()

    await expect(dialog).toHaveCount(0)
    expect(state.tickets.sent[`POST /projects/${ALPHA}/issues`]!.at(-1)).toMatchObject({
      title: 'Refonte des exports',
      epicColor: 'teal',
    })
  })
})

test.describe("palette d'un epic au doigt", () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true })

  test('cinq colonnes de cibles de 44 px, sans débordement', async ({ page }) => {
    await installBoardAndEpic(page)
    await page.goto(EPIC_TICKET)

    await expect(ticketGrid(page).getByRole('radio')).toHaveCount(13)
    expect(await rowsOf(ticketGrid(page))).toEqual([5, 5, 3])
    const box = await ticketGrid(page).getByRole('radio').first().boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    await noPageOverflow(page)
    await shoot(page, ticketGrid(page), 'palette-ticket-360-touch')
  })
})
