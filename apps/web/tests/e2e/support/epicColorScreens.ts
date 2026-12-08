/*
 * Écrans et faux serveurs partagés par les essais de la couleur d'un epic : le tableau et son epic ALP-9, la liste des
 * epics qui reprend une couleur écrite, et les captures.
 */

import type { Locator, Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { EPIC, installPlanningApi, type PlanningApiState } from '@tests/e2e/support/planningApi'
import { PLANNING_KEYS } from '@tests/e2e/support/planningScreens'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { project } from '@tests/e2e/support/projectsData'
import type { ReleasesApiState } from '@tests/e2e/support/releasesApi'
import { expect } from '@tests/e2e/support/test'
import { installTicketsApi, type TicketsApiState } from '@tests/e2e/support/ticketsApi'
import { issue, seedIssues, TYPE_IDS, typeRef } from '@tests/e2e/support/ticketsData'

const ALPHA = PROJECT_IDS.alpha

export const BOARD = `/projets/${ALPHA}/tableau`
export const EPICS = `/projets/${ALPHA}/epics`
export const EPIC_TICKET = `/projets/${ALPHA}/tickets/${EPIC.number}`

/** Vérifie que la page ne défile pas en largeur. */
export const noPageOverflow = async (page: Page): Promise<void> => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
}

/** Le tableau et l'epic ALP-9 de ses cartes : les faux serveurs des tickets et de la planification. */
export const installBoardAndEpic = async (
  page: Page,
): Promise<{ tickets: TicketsApiState; planning: PlanningApiState }> => {
  await installProjectsApi(page, {
    projects: [project(ALPHA, 'ALP', 'Refonte du portail', { permissions: PLANNING_KEYS })],
  })
  const tickets = await installTicketsApi(page, {
    issues: [
      ...seedIssues(ALPHA, 'ALP'),
      issue(ALPHA, EPIC.key, EPIC.number, EPIC.title, {
        id: EPIC.id,
        type: typeRef(TYPE_IDS.epic),
        childCount: 2,
      }),
    ],
  })
  const planning = await installPlanningApi(page)
  // Le vrai serveur sert la couleur de l'epic sur chaque enfant : le faux tableau la reprend à l'écriture.
  await page.route(`**/api/projects/${ALPHA}/issues/${EPIC.number}`, async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown> | null
    if (route.request().method() === 'PATCH' && body !== null && 'epicColor' in body) {
      for (const entry of planning.issues) {
        if (entry.parent?.id === EPIC.id) {
          entry.parent = { ...entry.parent, epicColor: body['epicColor'] as string | null }
        }
      }
    }
    await route.fallback()
  })

  return { tickets, planning }
}

/** Capture la page une fois `target` à l'écran et les apparitions finies. */
export const shoot = async (page: Page, target: Locator, name: string): Promise<void> => {
  await target.evaluate((element: Element) => element.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(600)
  await snap(page, name)
}

/** Le vrai serveur sert la nouvelle couleur dans la liste des epics : le faux la reprend à l'écriture. */
export const mirrorToReleases = async (page: Page, releases: ReleasesApiState): Promise<void> => {
  await page.route(`**/api/projects/${ALPHA}/issues/*`, async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown> | null
    const number = Number(new URL(route.request().url()).pathname.split('/').at(-1))
    const target = releases.epics.find((epic) => epic.number === number)
    if (route.request().method() === 'PATCH' && body !== null && target !== undefined) {
      target.epicColor = (body['epicColor'] as string | null | undefined) ?? target.epicColor
      target.version += 1
    }
    await route.fallback()
  })
}
