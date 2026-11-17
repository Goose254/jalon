import type { Locator, Page } from '@playwright/test'

import {
  installPlanningApi,
  seedSprints,
  type PlanningApiState,
} from '@tests/e2e/support/planningApi'
import {
  installProjectsApi,
  PROJECT_IDS,
  type ProjectsApiState,
} from '@tests/e2e/support/projectsApi'
import { ALL_PROJECT_KEYS, project } from '@tests/e2e/support/projectsData'
import { installTicketsApi } from '@tests/e2e/support/ticketsApi'

/** Les clés de planification que la personne de test porte, en plus de celles du projet fictif. */
export const PLANNING_KEYS: string[] = [...ALL_PROJECT_KEYS, 'issue.edit.any', 'issue.transition']

type Options = {
  permissions?: string[]
  sprints?: boolean
  planning?: Partial<PlanningApiState>
}

/** Installe les trois faux serveurs (projets, tickets, planification) pour un scénario de planification. */
export const installBoardScreens = async (
  page: Page,
  options: Options = {},
): Promise<{ projects: ProjectsApiState; planning: PlanningApiState }> => {
  const projects = await installProjectsApi(page, {
    projects: [
      project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', {
        permissions: options.permissions ?? PLANNING_KEYS,
        sprintsEnabled: options.sprints ?? false,
      }),
    ],
  })
  await installTicketsApi(page)
  const planning = await installPlanningApi(page, {
    sprints: options.sprints === true ? seedSprints() : [],
    sprintsEnabled: options.sprints ?? false,
    ...options.planning,
  })
  if (options.sprints === true && options.planning?.issues === undefined) {
    const [first, second, , , fifth] = planning.issues
    for (const [target, sprint] of [
      [first, planning.sprints[0]],
      [fifth, planning.sprints[0]],
      [second, planning.sprints[1]],
    ] as const) {
      target!.sprint = { id: sprint!.id, name: sprint!.name, state: sprint!.state }
    }
  }

  return { projects, planning }
}

/** Glisse un élément sur un autre avec la souris, par petits pas comme le fait une main. */
export const dragTo = async (
  page: Page,
  from: Locator,
  to: Locator,
  where: 'top' | 'center' | 'bottom' = 'center',
): Promise<void> => {
  await to.scrollIntoViewIfNeeded()
  await from.scrollIntoViewIfNeeded()
  const a = (await from.boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 12, { steps: 4 })
  // Le défilement automatique du glisser déplace la page : la cible se mesure une fois qu'il s'est posé.
  await page.waitForTimeout(250)
  const b = (await to.boundingBox())!
  const y = where === 'top' ? b.y + 4 : where === 'bottom' ? b.y + b.height - 4 : b.y + b.height / 2
  await page.mouse.move(b.x + b.width / 2, y, { steps: 14 })
}

/** Dépose ce que `dragTo` tient. */
export const drop = async (page: Page): Promise<void> => {
  await page.mouse.up()
}
