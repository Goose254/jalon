import { type Page } from '@playwright/test'

import { installCalendarApi, type CalendarApiState } from '@tests/e2e/support/calendarApi'
import { snap } from '@tests/e2e/support/evidence'
import { installFiltersApi } from '@tests/e2e/support/filtersApi'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { project } from '@tests/e2e/support/projectsData'
import { expect, test } from '@tests/e2e/support/test'
import {
  installTicketsApi,
  WORKER_PERMISSIONS,
  type TicketsApiState,
} from '@tests/e2e/support/ticketsApi'
import {
  issue,
  PEOPLE,
  seedIssues,
  STATUS_IDS,
  statusRef,
  TYPE_IDS,
  typeRef,
} from '@tests/e2e/support/ticketsData'

const CALENDAR = `/projets/${PROJECT_IDS.alpha}/calendrier`
const SPRINT_ID = '90000000-0000-4000-8000-000000000001'
const VERSION_ID = '91000000-0000-4000-8000-000000000001'

/** Tickets du projet : ceux de départ, plus des échéances en décembre 2026. */
const calendarIssues = () => {
  const base = seedIssues(PROJECT_IDS.alpha, 'ALP')
  base[0]!.epicColor = 'violet'
  base[1]!.parent!.epicColor = 'violet'
  base[2]!.dueDate = '2026-12-14'
  base[2]!.startDate = '2026-12-09'

  return [
    ...base,
    issue(PROJECT_IDS.alpha, 'ALP-5', 5, 'Préparer la recette', {
      assignee: PEOPLE.ada,
      dueDate: '2026-12-08',
    }),
    issue(
      PROJECT_IDS.alpha,
      'ALP-6',
      6,
      'Revoir les droits des invités sur les tableaux partagés',
      {
        type: typeRef(TYPE_IDS.bug),
        assignee: PEOPLE.sam,
        dueDate: '2026-12-15',
      },
    ),
    issue(PROJECT_IDS.alpha, 'ALP-7', 7, 'Clore la campagne', {
      status: statusRef(STATUS_IDS.done),
      dueDate: '2026-12-15',
    }),
    ...[8, 9, 10, 11].map((n) =>
      issue(PROJECT_IDS.alpha, `ALP-${n}`, n, `Tâche de lot ${n}`, { dueDate: '2026-12-17' }),
    ),
  ]
}

const open = async (
  page: Page,
  options: { permissions?: string[]; path?: string; calendar?: Partial<CalendarApiState> } = {},
): Promise<{ tickets: TicketsApiState; calendar: CalendarApiState }> => {
  await page.clock.install({ time: new Date('2026-12-10T10:00:00') })
  const permissions = options.permissions ?? WORKER_PERMISSIONS
  await installProjectsApi(page, {
    projects: [
      project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', { permissions }),
      project(PROJECT_IDS.beta, 'BET', 'Application mobile', { permissions: ['project.read'] }),
    ],
  })
  const tickets = await installTicketsApi(page, { issues: calendarIssues() })
  await installFiltersApi(page)
  const calendar = await installCalendarApi(page, tickets, {
    editable: permissions.includes('issue.edit.any'),
    sprints: [
      {
        id: SPRINT_ID,
        name: 'Sprint 4',
        state: 'active',
        startDate: '2026-12-07',
        endDate: '2026-12-18',
      },
    ],
    versions: [{ id: VERSION_ID, name: '1.2', state: 'unreleased', releaseDate: '2026-12-18' }],
    ...options.calendar,
  })
  await page.goto(options.path ?? CALENDAR)

  return { tickets, calendar }
}

/** Capture une fois les animations d'entrée finies. */
const settledSnap = async (page: Page, name: string): Promise<void> => {
  await page.evaluate((): Promise<unknown> =>
    Promise.all(document.getAnimations().map((animation: Animation) => animation.finished)),
  )
  await snap(page, name)
}

const grid = (page: Page) => page.getByRole('grid', { name: 'Calendrier des tickets' })
const day = (page: Page, name: RegExp) => grid(page).getByRole('gridcell', { name })

test.describe('calendrier du projet', () => {
  test('montre le mois : tickets, sprint, version, aujourd hui, retard et période dans l adresse', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 1300 })
    await open(page)

    await expect(page.getByRole('heading', { level: 3, name: 'Décembre 2026' })).toBeVisible()
    await expect(page).toHaveURL(/\/calendrier$/)
    await expect(day(page, /Jeudi 10 décembre 2026, Aujourd'hui/)).toBeVisible()
    await expect(
      day(page, /Mardi 8 décembre 2026, 1 ticket/).getByRole('link', { name: /ALP-5/ }),
    ).toContainText(/en retard/i)
    await expect(grid(page).getByText('Sprint 4').first()).toBeVisible()
    await expect(grid(page).getByRole('link', { name: /Version 1\.2/ })).toBeVisible()
    // « Masquer les terminés » est coché par défaut.
    await expect(grid(page).getByRole('link', { name: /ALP-7/ })).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: 'Masquer les terminés' })).toBeChecked()
  })

  test('navigue de mois en mois, passe en semaine, et l adresse suit', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1000 })
    await open(page)

    await page.getByRole('button', { name: 'Mois suivant' }).click()
    await expect(page.getByRole('heading', { level: 3, name: 'Janvier 2027' })).toBeVisible()
    await expect(page).toHaveURL(/mois=2027-01/)
    await page.getByRole('button', { name: "Aujourd'hui" }).click()
    await expect(page).toHaveURL(/mois=2026-12/)

    await page
      .getByRole('radiogroup', { name: 'Affichage du calendrier' })
      .getByText('Semaine')
      .click()
    await expect(page).toHaveURL(/semaine=2026-W50/)
    await expect(page.getByRole('heading', { level: 3, name: /Semaine 50/ })).toBeVisible()
    await expect(grid(page).getByRole('gridcell')).toHaveCount(7)

    await page.reload()
    await expect(page.getByRole('heading', { level: 3, name: /Semaine 50/ })).toBeVisible()
  })

  test('au clavier, les flèches parcourent les jours et Page suivante change de mois', async ({
    page,
  }) => {
    await open(page)

    await day(page, /Jeudi 10 décembre 2026/).focus()
    await page.keyboard.press('ArrowDown')
    await expect(day(page, /Jeudi 17 décembre 2026/)).toBeFocused()
    await page.keyboard.press('PageDown')
    await expect(page.getByRole('heading', { level: 3, name: 'Janvier 2027' })).toBeVisible()
    await expect(day(page, /Dimanche 17 janvier 2027/)).toBeFocused()
  })

  test('« + n autres » liste le jour entier, et un ticket s ouvre par son lien', async ({
    page,
  }) => {
    await open(page)

    const crowded = day(page, /Jeudi 17 décembre 2026, 4 tickets/)
    await crowded.getByRole('button', { name: /1 autre/ }).click()
    const popover = page.getByRole('dialog')
    await expect(popover.getByRole('link')).toHaveCount(4)
    await page.keyboard.press('Escape')

    await day(page, /Mardi 8 décembre/)
      .getByRole('link', { name: /ALP-5/ })
      .click()
    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets/5$`))
  })

  test('les filtres vivent dans l adresse avec les noms de la liste', async ({ page }) => {
    const { calendar } = await open(page)

    await page.getByRole('combobox', { name: 'Responsable' }).selectOption({ label: 'Moi' })
    await expect(page).toHaveURL(/assignee=me/)
    await expect(grid(page).getByRole('link', { name: /ALP-6/ })).toHaveCount(0)
    await expect(grid(page).getByRole('link', { name: /ALP-5/ })).toBeVisible()
    expect(calendar.reads.at(-1)?.getAll('assignee')).toEqual(['me'])

    await page.getByRole('checkbox', { name: 'Masquer les terminés' }).uncheck()
    await page
      .getByRole('combobox', { name: 'Responsable' })
      .selectOption({ label: 'Tout le monde' })
    await expect(grid(page).getByRole('link', { name: /ALP-7/ })).toBeVisible()
    await expect(grid(page).getByRole('link', { name: /ALP-7/ })).toContainText('terminé')
  })

  test('« Afficher les périodes » étend un ticket daté d un début en barre', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1300 })
    await open(page)

    await expect(day(page, /Lundi 14 décembre/).getByRole('link', { name: /ALP-3/ })).toBeVisible()
    await page.getByRole('switch', { name: 'Afficher les périodes' }).click()
    await expect(page).toHaveURL(/periodes=1/)
    await expect(
      grid(page)
        .getByRole('link', { name: /ALP-3.*du 9 décembre 2026 au 14 décembre 2026/ })
        .first(),
    ).toBeVisible()
  })

  test('replanifie au glisser-déposer, le PATCH portant l échéance et la version lue', async ({
    page,
  }) => {
    const { tickets } = await open(page)

    const chip = day(page, /Mardi 8 décembre/).getByRole('link', { name: /ALP-5/ })
    const target = day(page, /Mercredi 16 décembre 2026/)
    await target.scrollIntoViewIfNeeded()
    const from = (await chip.boundingBox())!
    const to = (await target.boundingBox())!
    await page.mouse.move(from.x + 20, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(from.x + 40, from.y + from.height / 2, { steps: 4 })
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
    await page.mouse.up()

    await expect(target.getByRole('link', { name: /ALP-5/ })).toBeVisible()
    expect(tickets.sent[`PATCH /projects/${PROJECT_IDS.alpha}/issues/5`]).toEqual([
      { dueDate: '2026-12-16', version: 1 },
    ])
    await expect(page.getByRole('status').filter({ hasText: 'ALP-5 : échéance au' })).toBeAttached()
  })

  test('replanifie au clavier par « Changer l échéance »', async ({ page }) => {
    const { tickets } = await open(page)

    await day(page, /Mardi 8 décembre/)
      .getByRole('button', { name: "Changer l'échéance : ALP-5" })
      .click()
    const dialog = page.getByRole('dialog', { name: "Changer l'échéance de ALP-5" })
    await dialog.getByLabel('Échéance').fill('2026-12-22')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(day(page, /Mardi 22 décembre/).getByRole('link', { name: /ALP-5/ })).toBeVisible()
    expect(tickets.sent[`PATCH /projects/${PROJECT_IDS.alpha}/issues/5`]).toEqual([
      { dueDate: '2026-12-22', version: 1 },
    ])
  })

  test('un refus remet le ticket à sa place et le dit', async ({ page }) => {
    const { tickets } = await open(page)
    tickets.staleNext = true

    await day(page, /Mardi 8 décembre/)
      .getByRole('button', { name: "Changer l'échéance : ALP-5" })
      .click()
    const dialog = page.getByRole('dialog', { name: "Changer l'échéance de ALP-5" })
    await dialog.getByLabel('Échéance').fill('2026-12-22')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(
      page.getByRole('alert').filter({ hasText: "ALP-5 a été modifié par quelqu'un d'autre" }),
    ).toBeVisible()
    await expect(day(page, /Mardi 8 décembre/).getByRole('link', { name: /ALP-5/ })).toBeVisible()
    await expect(day(page, /Mardi 22 décembre/).getByRole('link', { name: /ALP-5/ })).toHaveCount(0)
  })

  test('une personne qui lit seulement ne peut rien replanifier', async ({ page }) => {
    await open(page, { permissions: ['project.read'] })

    await expect(day(page, /Mardi 8 décembre/).getByRole('link', { name: /ALP-5/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /Changer l'échéance/ })).toHaveCount(0)
    await expect(grid(page).locator('[aria-roledescription="draggable"]')).toHaveCount(0)
  })

  test('« Sans échéance » liste les tickets ouverts sans date, qui reçoivent une date', async ({
    page,
  }) => {
    const { tickets } = await open(page)

    const aside = page.getByRole('complementary', { name: 'Sans échéance' })
    await expect(aside.getByRole('link', { name: /ALP-4/ })).toBeVisible()
    await expect(aside.getByRole('link', { name: 'Voir dans la liste' })).toHaveAttribute(
      'href',
      new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets\\?category=todo&category=in_progress`),
    )
    await aside.getByRole('button', { name: "Changer l'échéance : ALP-4" }).click()
    const dialog = page.getByRole('dialog', { name: "Changer l'échéance de ALP-4" })
    await dialog.getByLabel('Échéance').fill('2026-12-21')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(day(page, /Lundi 21 décembre/).getByRole('link', { name: /ALP-4/ })).toBeVisible()
    await expect(aside.getByRole('link', { name: /ALP-4/ })).toHaveCount(0)
    expect(tickets.sent[`PATCH /projects/${PROJECT_IDS.alpha}/issues/4`]).toEqual([
      { dueDate: '2026-12-21', version: 1 },
    ])
  })

  test('« Exporter (.ics) » télécharge la période affichée', async ({ page }) => {
    const { calendar } = await open(page)

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exporter (.ics)' }).click()
    expect((await download).suggestedFilename()).toBe('ALP-calendrier.ics')
    expect(calendar.exports[0]).toContain('from=2026-11-30')
    expect(calendar.exports[0]).toContain('to=2027-01-03')
  })

  test('à 360 px, la grille compacte compte les tickets et liste le jour touché', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 760 })
    await open(page)

    await expect(page.getByRole('heading', { level: 3, name: 'Décembre 2026' })).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
    await day(page, /Jeudi 17 décembre/).click()
    await expect(page.getByRole('link', { name: /ALP-8/ })).toBeVisible()
  })
})

test.describe('calendrier de Mes tickets', () => {
  test('montre les tickets assignés dans deux projets, chacun avec sa clé', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1300 })
    const { tickets } = await open(page, { path: '/mes-tickets' })
    const other = tickets.otherIssues.find((entry) => entry.key === 'BET-1')!
    other.dueDate = '2026-12-16'

    await page.getByText('Calendrier', { exact: true }).click()
    await expect(page).toHaveURL(/affichage=calendrier/)
    await expect(day(page, /Mardi 8 décembre/).getByRole('link', { name: /ALP-5/ })).toBeVisible()
    await expect(
      day(page, /Mercredi 16 décembre/).getByRole('link', { name: /BET-1/ }),
    ).toBeVisible()
    await expect(grid(page).getByRole('link', { name: /ALP-6/ })).toHaveCount(0)
    // BET n'est que lu : son ticket ne se replanifie pas.
    await expect(page.getByRole('button', { name: "Changer l'échéance : BET-1" })).toHaveCount(0)
    await expect(page.getByRole('button', { name: "Changer l'échéance : ALP-5" })).toBeVisible()
  })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`captures du calendrier, ${colorScheme}`, () => {
    test.use({ colorScheme })

    test('mois, semaine et périodes du projet, en large', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 1300 })
      await open(page)
      await expect(day(page, /Mardi 8 décembre/).getByRole('link', { name: /ALP-5/ })).toBeVisible()
      await settledSnap(page, `cal-project-month-${colorScheme}`)

      await page.getByRole('switch', { name: 'Afficher les périodes' }).click()
      await expect(page).toHaveURL(/periodes=1/)
      await expect(
        grid(page)
          .getByRole('link', { name: /ALP-3.*du 9 décembre/ })
          .first(),
      ).toBeVisible()
      await settledSnap(page, `cal-project-periods-${colorScheme}`)

      await page
        .getByRole('radiogroup', { name: 'Affichage du calendrier' })
        .getByText('Semaine')
        .click()
      await expect(grid(page).getByRole('gridcell')).toHaveCount(7)
      await settledSnap(page, `cal-project-week-${colorScheme}`)
    })

    test('Mes tickets en calendrier, en large', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 1300 })
      await open(page, { path: '/mes-tickets?affichage=calendrier' })
      await expect(day(page, /Mardi 8 décembre/).getByRole('link', { name: /ALP-5/ })).toBeVisible()
      await settledSnap(page, `cal-mine-month-${colorScheme}`)
    })

    test('à 360 px, grille compacte et jour choisi', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 1400 })
      await open(page)
      await day(page, /Jeudi 17 décembre/).click()
      await expect(page.getByRole('link', { name: /ALP-8/ })).toBeVisible()
      await settledSnap(page, `cal-phone-${colorScheme}`)
    })
  })
}
