import type { Locator, Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installOverviewApi } from '@tests/e2e/support/overviewApi'
import {
  EMPTY_PROJECT_OVERVIEW,
  FULL_PROJECT_OVERVIEW,
  installProjectOverviewApi,
  NO_SPRINT_PROJECT_OVERVIEW,
} from '@tests/e2e/support/projectOverviewApi'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { project } from '@tests/e2e/support/projectsData'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketsApi, WORKER_PERMISSIONS } from '@tests/e2e/support/ticketsApi'
import { PEOPLE, STATUS_IDS } from '@tests/e2e/support/ticketsData'

const OVERVIEW = `/projets/${PROJECT_IDS.alpha}/apercu`

const LONG_DESCRIPTION: string = Array.from(
  { length: 6 },
  (_, index: number): string =>
    `Paragraphe ${index + 1} : la refonte du portail reprend les parcours des équipes, un par un, sans rien casser.`,
).join('\n')

/** Projet alpha avec une description longue, puis les faux serveurs des tickets et du tableau de bord. */
const open = async (page: Page, overview: unknown, status: number = 200) => {
  await installProjectsApi(page, {
    projects: [
      project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', {
        category: 'Interne',
        description: LONG_DESCRIPTION,
        permissions: WORKER_PERMISSIONS,
        sprintsEnabled: true,
      }),
    ],
  })
  await installTicketsApi(page)
  await installOverviewApi(page)
  const api = await installProjectOverviewApi(page, overview, status)
  await page.goto(OVERVIEW)

  return api
}

/** Une tuile : sa section, retrouvée par son titre. */
const tile = (page: Page, title: string): Locator =>
  page.locator('section').filter({
    has: page.getByRole('heading', { level: 2, name: title, exact: true }),
  })

test.describe("tableau de bord de l'aperçu", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('montre chaque tuile avec ses chiffres écrits, en clair et en sombre', async ({ page }) => {
    await open(page, FULL_PROJECT_OVERVIEW)

    const statuses = tile(page, 'Tickets par statut')
    await expect(statuses.getByText('44 tickets actifs')).toBeVisible()
    await expect(
      statuses.getByRole('listitem').filter({ hasText: 'À faire' }).first(),
    ).toContainText('14 (32 %)')
    await expect(
      statuses.getByRole('link', { name: 'En cours : 9 tickets, voir la liste' }),
    ).toBeVisible()
    const sprint = tile(page, 'Sprint actif')
    await expect(sprint.getByText('Sprint 7')).toBeVisible()
    await expect(sprint.getByText('4 jours restants')).toBeVisible()
    await expect(sprint.getByText('7 tickets terminés sur 12')).toBeVisible()
    await expect(sprint.getByText('19 points terminés sur 34')).toBeVisible()
    const due = tile(page, 'Échéances')
    await expect(
      due.getByRole('link', { name: '2 tickets en retard, voir la liste' }),
    ).toBeVisible()
    await expect(due.getByRole('listitem')).toHaveCount(5)
    await expect(due.getByRole('listitem').first()).toContainText('En retard depuis le')
    const stalled = tile(page, 'Sans changement')
    await expect(
      stalled.getByRole('link', { name: '3 tickets en cours sans changement depuis 14 jours' }),
    ).toBeVisible()
    await expect(stalled.getByRole('listitem')).toHaveCount(3)
    await expect(stalled.getByRole('listitem').first()).toContainText('Dernier changement le')
    const version = tile(page, 'Prochaine version')
    await expect(version.getByRole('link', { name: 'Ouvrir la version 2.0' })).toBeVisible()
    await expect(version.getByText('11 tickets terminés sur 18')).toBeVisible()
    const workload = tile(page, 'Charge par responsable')
    await expect(workload.getByRole('listitem')).toHaveCount(5)
    await expect(workload.getByRole('listitem').first()).toContainText('Sam Durand')
    await expect(workload.getByRole('listitem').first()).toContainText('8 tickets')
    await expect(workload.getByRole('listitem').last()).toContainText('Non assigné')

    // La description longue se replie, puis se déplie.
    const more = page.getByRole('button', { name: 'Afficher plus' })
    await expect(more).toHaveAttribute('aria-expanded', 'false')
    await snap(page, 'proj-dash-full-light')
    await workload.scrollIntoViewIfNeeded()
    await snap(page, 'proj-dash-full-light-bottom')
    await page.emulateMedia({ colorScheme: 'dark' })
    await snap(page, 'proj-dash-full-dark-bottom')
    await page.evaluate(() => window.scrollTo(0, 0))
    await snap(page, 'proj-dash-full-dark')
    await more.click()
    await expect(page.getByRole('button', { name: 'Afficher moins' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  test('un projet vide dit quoi faire dans chaque tuile', async ({ page }) => {
    await open(page, EMPTY_PROJECT_OVERVIEW)

    const statuses = tile(page, 'Tickets par statut')
    await expect(statuses.getByText('0 ticket actif')).toBeVisible()
    await expect(statuses.getByRole('link', { name: 'Créer un ticket' })).toBeVisible()
    await expect(
      tile(page, 'Échéances').getByText(/Aucune échéance passée ni proche/),
    ).toBeVisible()
    await expect(
      tile(page, 'Prochaine version').getByRole('link', { name: 'Aller aux versions' }),
    ).toBeVisible()
    await expect(
      tile(page, 'Charge par responsable').getByText(/Aucun ticket non terminé/),
    ).toBeVisible()
    await expect(
      tile(page, 'Sans changement').getByText('Aucun ticket en cours ne stagne.'),
    ).toBeVisible()
    await expect(tile(page, 'Échéances').getByRole('link')).toHaveCount(0)
    await tile(page, 'Charge par responsable').scrollIntoViewIfNeeded()
    await snap(page, 'proj-dash-empty-light')
  })

  test('sans sprints, la tuile du sprint est absente ; sans sprint actif, elle mène au backlog', async ({
    page,
  }) => {
    await open(page, NO_SPRINT_PROJECT_OVERVIEW)
    await expect(tile(page, 'Échéances')).toBeVisible()
    await expect(tile(page, 'Sprint actif')).toHaveCount(0)
    await tile(page, 'Charge par responsable').scrollIntoViewIfNeeded()
    await snap(page, 'proj-dash-no-sprint-light')

    await page.unroute(/\/api\/projects\/[^/]+\/overview$/)
    await installProjectOverviewApi(page, { ...FULL_PROJECT_OVERVIEW, sprint: null })
    await page.reload()
    const sprint = tile(page, 'Sprint actif')
    await expect(sprint.getByText(/Aucun sprint en cours/)).toBeVisible()
    await expect(sprint.getByRole('link', { name: 'Aller au backlog' })).toHaveAttribute(
      'href',
      `/projets/${PROJECT_IDS.alpha}/backlog`,
    )
  })

  test("un échec garde la description et l'activité, et propose de réessayer", async ({ page }) => {
    const api = await open(page, FULL_PROJECT_OVERVIEW, 500)

    await expect(page.getByText('Impossible de charger le tableau de bord.')).toBeVisible()
    await expect(page.getByText(/Paragraphe 1/)).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Activité' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Échéances' })).toHaveCount(0)
    const before = api.calls
    await page.getByRole('button', { name: 'Réessayer' }).click()
    await expect.poll(() => api.calls).toBeGreaterThan(before)
  })

  test('les liens des tuiles ouvrent la liste avec le bon filtre', async ({ page }) => {
    await open(page, FULL_PROJECT_OVERVIEW)
    const tickets = `/projets/${PROJECT_IDS.alpha}/tickets`

    await tile(page, 'Tickets par statut')
      .getByRole('link', { name: 'En cours : 9 tickets, voir la liste' })
      .click()
    await expect(page).toHaveURL(`${tickets}?status=${STATUS_IDS.doing}&subtasks=true`)
    await page.goBack()

    await tile(page, 'Échéances')
      .getByRole('link', { name: '2 tickets en retard, voir la liste' })
      .click()
    await expect(page).toHaveURL(
      `${tickets}?category=todo&category=in_progress&dueBefore=2026-12-09&sort=dueDate&order=asc&subtasks=true`,
    )
    await page.goBack()

    await tile(page, 'Échéances')
      .getByRole('link', { name: "4 tickets à échéance d'ici 7 jours, voir la liste" })
      .click()
    await expect(page).toHaveURL(
      `${tickets}?category=todo&category=in_progress&dueAfter=2026-12-10&dueBefore=2026-12-17&sort=dueDate&order=asc&subtasks=true`,
    )
    await page.goBack()

    await tile(page, 'Sans changement')
      .getByRole('link', { name: '3 tickets en cours sans changement depuis 14 jours' })
      .click()
    await expect(page).toHaveURL(
      `${tickets}?category=in_progress&updatedBefore=2026-11-26&sort=updated&order=asc&subtasks=true`,
    )
    await page.goBack()

    await tile(page, 'Charge par responsable')
      .getByRole('link', { name: 'Sam Durand : 8 tickets non terminés, voir la liste' })
      .click()
    await expect(page).toHaveURL(
      `${tickets}?assignee=${PEOPLE.sam.id}&category=todo&category=in_progress&subtasks=true`,
    )
    await page.goBack()

    await tile(page, 'Sprint actif')
      .getByRole('link', { name: 'Ouvrir le tableau du sprint' })
      .click()
    await expect(page).toHaveURL(`/projets/${PROJECT_IDS.alpha}/tableau`)
  })
})

test.describe("tableau de bord de l'aperçu sur téléphone", () => {
  test.use({ viewport: { width: 360, height: 780 } })

  test('une colonne, sans débordement, en clair et en sombre', async ({ page }) => {
    await open(page, FULL_PROJECT_OVERVIEW)
    await expect(tile(page, 'Charge par responsable')).toBeVisible()

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflow).toBe(false)
    const lefts = await Promise.all(
      ['Tickets par statut', 'Sprint actif', 'Échéances', 'Prochaine version'].map(
        async (title: string): Promise<number> => (await tile(page, title).boundingBox())?.x ?? -1,
      ),
    )
    expect(new Set(lefts).size).toBe(1)
    await snap(page, 'proj-dash-phone-light')
    await tile(page, 'Charge par responsable').scrollIntoViewIfNeeded()
    await snap(page, 'proj-dash-phone-light-bottom')
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.evaluate(() => window.scrollTo(0, 0))
    await snap(page, 'proj-dash-phone-dark')
  })
})
