import { type Locator, type Page } from '@playwright/test'

import {
  BOARD,
  EPIC_TICKET,
  EPICS,
  installBoardAndEpic,
  mirrorToReleases,
  noPageOverflow,
  shoot,
} from '@tests/e2e/support/epicColorScreens'
import { snap } from '@tests/e2e/support/evidence'
import { EPIC } from '@tests/e2e/support/planningApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens } from '@tests/e2e/support/ticketsApi'

const ALPHA = PROJECT_IDS.alpha

/** Couples texte et fond attendus des jetons `--jl-ok-*`, `--jl-warn-*` et `--jl-info-*`, par thème. */
const TOKENS = {
  light: {
    ok: ['rgb(23, 105, 75)', 'rgb(225, 242, 234)'],
    warn: ['rgb(111, 82, 0)', 'rgb(248, 238, 203)'],
    info: ['rgb(39, 64, 111)', 'rgb(228, 233, 245)'],
  },
  dark: {
    ok: ['rgb(111, 211, 164)', 'rgb(21, 50, 38)'],
    warn: ['rgb(230, 193, 92)', 'rgb(52, 41, 15)'],
    info: ['rgb(159, 179, 240)', 'rgb(28, 37, 64)'],
  },
} as const

type Theme = keyof typeof TOKENS
type Tone = keyof (typeof TOKENS)['light']

const colorsOf = (badge: Locator): Promise<[string, string]> =>
  badge.evaluate((element: Element): [string, string] => {
    const style = getComputedStyle(element)

    return [style.color, style.backgroundColor]
  })

const expectTone = async (badge: Locator, theme: Theme, tone: Tone): Promise<void> => {
  await expect(badge).toHaveAttribute('data-epic-color', tone)
  // Le thème suit le système : après un changement de préférence, la teinte se lit une fois appliquée.
  await expect.poll(() => colorsOf(badge)).toEqual([...TOKENS[theme][tone]])
}

const firstEpicBadge = (page: Page): Locator =>
  page.locator('li[id^="card-"] [class*="cardEpic"] [data-epic]').first()

test.describe("couleur d'un epic", () => {
  test("choisie sur l'epic, elle part au serveur et teinte la pastille des cartes de ses enfants", async ({
    page,
  }) => {
    const { tickets } = await installBoardAndEpic(page)
    await page.goto(BOARD)
    const badge = firstEpicBadge(page)
    await expect(badge).toHaveAttribute('data-tone', 'outline')
    await expect(badge).not.toHaveAttribute('data-epic-color')

    await page.goto(EPIC_TICKET)
    const swatches = page.getByRole('radiogroup', { name: 'Couleur' })
    await expect(swatches.getByRole('radio', { name: 'Aucune couleur' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await swatches.getByRole('radio', { name: 'Vert' }).click()

    await expect(swatches.getByRole('radio', { name: 'Vert' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(tickets.sent[`PATCH /projects/${ALPHA}/issues/${EPIC.number}`]).toEqual([
      { epicColor: 'ok', version: 1 },
    ])
    await shoot(page, swatches, 'epic-color-ticket-light')

    await page.goto(BOARD)
    await expectTone(firstEpicBadge(page), 'light', 'ok')
    await expect(firstEpicBadge(page)).toHaveText(EPIC.title)
    await snap(page, 'epic-color-board-light')
  })

  test('les flèches parcourent les pastilles sans écrire ; Entrée choisit', async ({ page }) => {
    const { tickets } = await installBoardAndEpic(page)
    await page.goto(EPIC_TICKET)
    const swatches = page.getByRole('radiogroup', { name: 'Couleur' })

    await swatches.getByRole('radio', { name: 'Aucune couleur' }).focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect(swatches.getByRole('radio', { name: 'Bleu', exact: true })).toBeFocused()
    expect(tickets.sent[`PATCH /projects/${ALPHA}/issues/${EPIC.number}`]).toBeUndefined()
    await page.keyboard.press('Enter')

    await expect(swatches.getByRole('radio', { name: 'Bleu', exact: true })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(tickets.sent[`PATCH /projects/${ALPHA}/issues/${EPIC.number}`]).toEqual([
      { epicColor: 'info', version: 1 },
    ])
  })

  test('la pastille teintée reste lisible en thème sombre', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    const { planning } = await installBoardAndEpic(page)
    for (const entry of planning.issues) {
      if (entry.parent?.id === EPIC.id) {
        entry.parent = { ...entry.parent, epicColor: 'warn' }
      }
    }
    await page.goto(BOARD)

    await expectTone(firstEpicBadge(page), 'dark', 'warn')
    await snap(page, 'epic-color-board-dark')
    await page.goto(EPIC_TICKET)
    await shoot(page, page.getByRole('radiogroup', { name: 'Couleur' }), 'epic-color-ticket-dark')
  })

  test('le tableau des epics montre la pastille et change la couleur sans ouvrir l epic', async ({
    page,
  }) => {
    const { tickets, releases } = await installPlanningScreens(page)
    await mirrorToReleases(page, releases)
    await page.goto(EPICS)
    const table = page.getByRole('table', { name: 'Epics du projet' })
    const colored = table.getByRole('row').filter({ hasText: 'ALP-20' })
    await expectTone(colored.locator('[data-epic]'), 'light', 'info')
    await expect(colored.locator('[data-epic]')).toHaveText('Migration des données')

    const row = table.getByRole('row').filter({ hasText: 'ALP-1' })
    await row.getByRole('button', { name: "Couleur de l'epic ALP-1" }).click()
    await page
      .getByRole('radiogroup', { name: 'Couleur de ALP-1' })
      .getByRole('radio', { name: 'Ambre' })
      .click()

    await expect(page).toHaveURL(new RegExp(`${EPICS}$`))
    expect(tickets.sent[`PATCH /projects/${ALPHA}/issues/1`]).toEqual([
      { epicColor: 'warn', version: 1 },
    ])
    await expectTone(row.locator('[data-epic]'), 'light', 'warn')
    await snap(page, 'epic-color-epics-light')
    await page.emulateMedia({ colorScheme: 'dark' })
    await expectTone(row.locator('[data-epic]'), 'dark', 'warn')
    await snap(page, 'epic-color-epics-dark')
  })

  test('à 390 px, rien ne déborde : tableau, epic et liste des epics', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const { tickets, planning } = await installBoardAndEpic(page)
    for (const entry of [...planning.issues, ...tickets.issues]) {
      if (entry.parent !== null) {
        entry.parent = { ...entry.parent, epicColor: 'ok' }
      }
    }

    await page.goto(BOARD)
    await expect(firstEpicBadge(page)).toBeVisible()
    await noPageOverflow(page)
    await snap(page, 'epic-color-board-390')
    await page.goto(EPIC_TICKET)
    await expect(page.getByRole('radiogroup', { name: 'Couleur' })).toBeVisible()
    await noPageOverflow(page)
    await shoot(page, page.getByRole('radiogroup', { name: 'Couleur' }), 'epic-color-ticket-390')
    await page.goto(`/projets/${ALPHA}/tickets/2`)
    await expectTone(page.locator('header [data-epic]'), 'light', 'ok')
    await noPageOverflow(page)
    await snap(page, 'epic-color-child-390')
  })

  test('la feuille de route et les lignes par epic portent la couleur', async ({ page }) => {
    const { releases } = await installPlanningScreens(page)
    releases.epics[0]!.epicColor = 'ok'
    await page.goto(`/projets/${ALPHA}/feuille-de-route`)

    const region = page.getByRole('region', { name: /ligne de temps/i })
    await expect(page.locator('a[data-epic-color="ok"]').first()).toBeVisible()
    await expectTone(
      page.locator('[data-epic]').filter({ hasText: 'Migration des données' }).first(),
      'light',
      'info',
    )
    await shoot(page, region.or(page.locator('main')).first(), 'epic-color-roadmap-light')

    const { planning } = await installBoardAndEpic(page)
    for (const entry of planning.issues) {
      if (entry.parent?.id === EPIC.id) {
        entry.parent = { ...entry.parent, epicColor: 'info' }
      }
    }
    await page.goto(BOARD)
    await page.getByText('Par epic', { exact: true }).click()
    const lane = page.getByRole('button', { name: /ALP-9 Refonte du portail/ })
    await expectTone(lane.locator('[data-epic]'), 'light', 'info')
    await shoot(page, lane, 'epic-color-lanes-light')
  })

  test('à 390 px, la liste des epics ne déborde pas de la page', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await installPlanningScreens(page)
    await page.goto(EPICS)

    await expect(page.getByRole('table', { name: 'Epics du projet' })).toBeVisible()
    await noPageOverflow(page)
    await snap(page, 'epic-color-epics-390')
  })
})
