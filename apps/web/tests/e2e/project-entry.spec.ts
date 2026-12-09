import { type Locator, type Page, type Route } from '@playwright/test'

import { installOverviewApi, installReportsApi } from '@tests/e2e/support/overviewApi'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { ME_ID, project } from '@tests/e2e/support/projectsData'
import { installReleasesApi } from '@tests/e2e/support/releasesApi'
import { expect, test } from '@tests/e2e/support/test'
import {
  installPlanningScreens,
  installTicketsApi,
  PLANNER_PERMISSIONS,
} from '@tests/e2e/support/ticketsApi'

const BASE = `/projets/${PROJECT_IDS.alpha}`
const BETA = `/projets/${PROJECT_IDS.beta}`

/** Préférences de la personne connectée, modifiables pendant le test comme sur le serveur. */
type Preferences = Record<string, unknown>

/**
 * Remplace la session des faux serveurs par une session qui porte des préférences, et la route des préférences qui
 * les enregistre : la session relue après un enregistrement rend le nouveau choix.
 */
const installPreferences = async (page: Page, projectEntryTab?: string): Promise<Preferences> => {
  const preferences: Preferences = {
    timeZone: null,
    dateFormat: null,
    theme: null,
    startPage: 'projects',
    ...(projectEntryTab === undefined ? {} : { projectEntryTab }),
    fontScale: null,
    density: null,
    shortcutsEnabled: null,
  }
  const json = (route: Route, body: unknown): Promise<void> =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  await page.route('**/api/auth/me', (route: Route) =>
    json(route, {
      id: ME_ID,
      email: 'ada.admin@example.com',
      displayName: 'Ada Admin',
      isInstanceAdmin: false,
      signInMethod: 'local',
      instancePermissions: ['instance.projects.create'],
      avatarColor: null,
      avatar: { kind: 'initials' },
      preferences,
    }),
  )
  await page.route('**/api/account/preferences', (route: Route) => {
    if (route.request().method() === 'PATCH') {
      Object.assign(preferences, route.request().postDataJSON())
    }

    return json(route, preferences)
  })

  return preferences
}

const selectedTab = (page: Page): Locator => page.getByRole('tab', { selected: true })

/** Deux projets planifiés : « Refonte du portail » ouvre l'onglet donné, « Application mobile » garde le tableau. */
const installTwoProjects = async (page: Page, alphaTab: string): Promise<void> => {
  await installProjectsApi(page, {
    projects: [
      project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', {
        permissions: PLANNER_PERMISSIONS,
        sprintsEnabled: true,
        entryTab: alphaTab,
      }),
      project(PROJECT_IDS.beta, 'BET', 'Application mobile', {
        permissions: PLANNER_PERMISSIONS,
        sprintsEnabled: true,
      }),
    ],
  })
  const releases = await installReleasesApi(page)
  await installTicketsApi(page, {
    planningRefs: {
      versions: releases.versions.map(({ id, name, state }) => ({ id, name, state })),
      sprints: releases.sprints,
    },
  })
}

test.describe("onglet d'ouverture d'un projet", () => {
  test("l'adresse nue d'un projet ouvre le tableau sans préférence enregistrée", async ({
    page,
  }) => {
    await installPlanningScreens(page)
    await installPreferences(page)
    await page.goto(BASE)

    await expect(page).toHaveURL(new RegExp(`${BASE}/tableau$`))
    await expect(selectedTab(page)).toHaveText('Tableau')
  })

  test("l'adresse nue d'un projet ouvre l'onglet choisi : le backlog", async ({ page }) => {
    await installPlanningScreens(page)
    await installPreferences(page, 'backlog')
    await page.goto(BASE)

    await expect(page).toHaveURL(new RegExp(`${BASE}/backlog$`))
    await expect(selectedTab(page)).toHaveText('Backlog')
  })

  test('« Planification » ouvre les versions', async ({ page }) => {
    await installPlanningScreens(page)
    await installPreferences(page, 'planning')
    await page.goto(BASE)

    await expect(page).toHaveURL(new RegExp(`${BASE}/versions$`))
    await expect(selectedTab(page)).toHaveText('Planification')
  })

  test('les rapports, quand le projet en a, attendent leur index puis s ouvrent', async ({
    page,
  }) => {
    await installPlanningScreens(page)
    await installReportsApi(page)
    await installPreferences(page, 'reports')
    await page.goto(BASE)

    await expect(page).toHaveURL(new RegExp(`${BASE}/rapports$`))
    await expect(selectedTab(page)).toHaveText('Rapports')
  })

  test('un onglet absent du projet laisse la place au premier onglet de la barre', async ({
    page,
  }) => {
    await installPlanningScreens(page)
    await installReportsApi(page, { available: false })
    await installPreferences(page, 'reports')
    await page.goto(BASE)

    await expect(page).toHaveURL(new RegExp(`${BASE}/tickets$`))
    await expect(selectedTab(page)).toHaveText('Tickets')
  })

  test('sans les sprints, le tableau reste l onglet d ouverture', async ({ page }) => {
    await installPlanningScreens(page, PLANNER_PERMISSIONS, false)
    await installPreferences(page)
    await page.goto(BASE)

    await expect(page).toHaveURL(new RegExp(`${BASE}/tableau$`))
  })

  test("la liste des projets et l'accueil ouvrent l'onglet choisi", async ({ page }) => {
    await installPlanningScreens(page)
    await installOverviewApi(page)
    await installPreferences(page, 'backlog')
    await page.goto('/projets')

    await page.getByRole('row', { name: /Refonte du portail/ }).focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(new RegExp(`${BASE}/backlog$`))

    await page.goto('/accueil')
    await page
      .locator('section')
      .filter({ has: page.getByRole('heading', { level: 2, name: /Ce qui m'est assigné/ }) })
      .getByRole('link', { name: 'ALP', exact: true })
      .click()
    await expect(page).toHaveURL(new RegExp(`${BASE}/backlog$`))
  })

  test("un lien vers un onglet précis l'ouvre tel quel", async ({ page }) => {
    await installPlanningScreens(page)
    await installPreferences(page, 'backlog')
    await page.goto(`${BASE}/apercu`)

    await expect(page).toHaveURL(new RegExp(`${BASE}/apercu$`))
    await expect(selectedTab(page)).toHaveText('Aperçu')
  })

  test('le choix fait dans les préférences vaut aussitôt, sans recharger', async ({ page }) => {
    await installPlanningScreens(page)
    const preferences: Preferences = await installPreferences(page)
    await page.goto('/compte/preferences')

    const field = page.getByLabel("Onglet d'ouverture d'un projet")
    await expect(field).toHaveValue('project')
    await expect(field.locator('option:checked')).toHaveText('Celui choisi par le projet')
    await field.selectOption('backlog')
    await expect(page.getByText('Préférences enregistrées.')).toBeVisible()
    expect(preferences['projectEntryTab']).toBe('backlog')

    await page.getByRole('link', { name: 'Projets', exact: true }).click()
    await page.getByRole('row', { name: /Refonte du portail/ }).focus()
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(new RegExp(`${BASE}/backlog$`))
  })

  test("en suivant le projet, chaque projet ouvre l'onglet qu'il a choisi", async ({ page }) => {
    await installTwoProjects(page, 'backlog')
    await installPreferences(page, 'project')
    await page.goto(BASE)

    await expect(page).toHaveURL(new RegExp(`${BASE}/backlog$`))
    await expect(selectedTab(page)).toHaveText('Backlog')

    await page.goto(BETA)
    await expect(page).toHaveURL(new RegExp(`${BETA}/tableau$`))
    await expect(selectedTab(page)).toHaveText('Tableau')
  })

  test("un choix personnel l'emporte sur celui du projet", async ({ page }) => {
    await installTwoProjects(page, 'backlog')
    await installPreferences(page, 'overview')
    await page.goto(BASE)

    await expect(page).toHaveURL(new RegExp(`${BASE}/apercu$`))
    await expect(selectedTab(page)).toHaveText('Aperçu')
  })

  test("l'onglet choisi dans les paramètres du projet vaut à l'entrée suivante", async ({
    page,
  }) => {
    await installTwoProjects(page, 'board')
    await installPreferences(page, 'project')
    await page.goto(`${BASE}/parametres`)

    const field = page.getByLabel("Onglet d'ouverture par défaut")
    await expect(field).toHaveValue('board')
    await expect(
      page.getByText('Chacun peut choisir un autre onglet dans ses préférences.'),
    ).toBeVisible()
    await field.selectOption('backlog')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Les réglages sont enregistrés.')).toBeVisible()

    await page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('link', { name: 'Projets', exact: true })
      .click()
    await page.getByRole('row', { name: /Refonte du portail/ }).focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(new RegExp(`${BASE}/backlog$`))
  })
})
