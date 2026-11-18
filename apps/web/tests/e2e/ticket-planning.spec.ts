import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { SPRINT_IDS, VERSION_IDS } from '@tests/e2e/support/releasesApi'
import { expect, test } from '@tests/e2e/support/test'
import {
  installPlanningScreens,
  PLANNER_PERMISSIONS,
  WORKER_PERMISSIONS,
} from '@tests/e2e/support/ticketsApi'

const BASE = `/projets/${PROJECT_IDS.alpha}/tickets`
const API = `/projects/${PROJECT_IDS.alpha}/issues`

const side = (page: import('@playwright/test').Page) =>
  page.getByRole('complementary', { name: 'Champs du ticket' })

test.describe('planification sur la fiche', () => {
  test('définit les points, la version et le sprint sur place, avec leur historique en français', async ({
    page,
  }) => {
    const { tickets } = await installPlanningScreens(page)
    await page.goto(`${BASE}/3`)

    await expect(side(page).getByText('Non estimé')).toBeVisible()
    await expect(side(page).getByText('Aucune version')).toBeVisible()
    await expect(side(page).getByText('Aucun sprint')).toBeVisible()

    await page.getByRole('button', { name: 'Modifier : Points' }).click()
    await page.getByRole('textbox', { name: 'Points' }).fill('2,5')
    await page.getByRole('textbox', { name: 'Points' }).press('Enter')
    await expect(side(page).getByText('2,5 points')).toBeVisible()

    await page.getByRole('button', { name: 'Modifier : Version' }).click()
    const versionList = page.getByLabel('Version', { exact: true })
    // Les versions à venir seulement : ni la publiée ni l'archivée.
    await expect(versionList.locator('option')).toHaveText(['Aucune version', '1.1', '1.2'])
    await versionList.selectOption({ label: '1.1' })
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(side(page).getByRole('link', { name: '1.1' })).toBeVisible()

    await page.getByRole('button', { name: 'Modifier : Sprint' }).click()
    const sprintList = page.getByLabel('Sprint', { exact: true })
    // Les sprints actifs et planifiés seulement : pas le sprint clos.
    await expect(sprintList.locator('option')).toHaveText([
      'Aucun sprint',
      'Sprint 4 (actif)',
      'Sprint 5 (planifié)',
    ])
    await sprintList.selectOption({ label: 'Sprint 5 (planifié)' })
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(side(page).getByText('Sprint 5')).toBeVisible()

    const sent = tickets.sent[`PATCH ${API}/3`]!
    expect(sent).toEqual([
      { points: 2.5, version: 1 },
      { fixVersionId: VERSION_IDS.next, version: 2 },
      { sprintId: SPRINT_IDS.planned, version: 3 },
    ])

    await page.getByRole('tab', { name: 'Historique' }).click()
    await expect(page.getByText('a changé les points')).toBeVisible()
    await expect(page.getByText('a changé la version')).toBeVisible()
    await expect(page.getByText('a changé le sprint')).toBeVisible()
    await expect(page.getByText('Défini sur « 2,5 »')).toBeVisible()
  })

  test('refuse des points hors des bornes avant tout envoi, et vider le champ efface', async ({
    page,
  }) => {
    const { tickets } = await installPlanningScreens(page)
    tickets.issues[2]!.points = 8
    await page.goto(`${BASE}/3`)

    await page.getByRole('button', { name: 'Modifier : Points' }).click()
    const field = page.getByRole('textbox', { name: 'Points' })
    await field.fill('1000')
    await field.press('Enter')
    await expect(page.getByText('Les points vont de 0 à 999')).toBeVisible()
    await field.fill('2,55')
    await field.press('Enter')
    await expect(page.getByText('Les points vont de 0 à 999')).toBeVisible()
    expect(tickets.sent[`PATCH ${API}/3`]).toBeUndefined()

    await field.fill('')
    await field.press('Enter')
    await expect(side(page).getByText('Non estimé')).toBeVisible()
    expect(tickets.sent[`PATCH ${API}/3`]).toEqual([{ points: null, version: 1 }])
  })

  test('refus stale : bandeau, saisie conservée puis réappliquée', async ({ page }) => {
    const { tickets } = await installPlanningScreens(page)
    tickets.staleNext = true
    await page.goto(`${BASE}/2`)

    await page.getByRole('button', { name: 'Modifier : Points' }).click()
    const field = page.getByRole('textbox', { name: 'Points' })
    await field.fill('13')
    await field.press('Enter')

    await expect(page.getByText("Votre saisie n'a pas été perdue")).toBeVisible()
    await expect(field).toHaveValue('13')

    await field.press('Enter')
    await expect(side(page).getByText('13 points')).toBeVisible()
    expect(tickets.sent[`PATCH ${API}/2`]!.at(-1)).toEqual({ points: 13, version: 2 })
  })

  test("n'offre le sprint qu'avec des sprints, et seulement à qui les gère", async ({ page }) => {
    await installPlanningScreens(page, WORKER_PERMISSIONS, true)
    await page.goto(`${BASE}/3`)

    await expect(side(page).getByText('Aucun sprint')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Modifier : Sprint' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Modifier : Version' })).toBeVisible()
  })

  test("cache le sprint d'un projet sans sprints, et d'un epic", async ({ page }) => {
    await installPlanningScreens(page, PLANNER_PERMISSIONS, false)
    await page.goto(`${BASE}/3`)
    await expect(side(page).getByText('Version', { exact: true })).toBeVisible()
    await expect(side(page).getByText('Sprint', { exact: true })).toHaveCount(0)

    await page.goto(`${BASE}/1`)
    await expect(side(page).getByText('Sprint', { exact: true })).toHaveCount(0)
  })

  test("un epic montre sa date de début à côté de l'échéance et l'enregistre au jour près", async ({
    page,
  }) => {
    const { tickets } = await installPlanningScreens(page)
    await page.goto(`${BASE}/1`)

    await expect(side(page).getByText('Date de début', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Modifier : Date de début' }).click()
    await page.getByLabel('Date de début', { exact: true }).fill('2026-03-03')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(side(page).getByText('3 mars 2026')).toBeVisible()
    expect(tickets.sent[`PATCH ${API}/1`]).toEqual([{ startDate: '2026-03-03', version: 1 }])

    await page.goto(`${BASE}/2`)
    await expect(side(page).getByText('Date de début', { exact: true })).toHaveCount(0)
  })

  test('une version publiée reste proposée pour le ticket qui la porte', async ({ page }) => {
    const { tickets } = await installPlanningScreens(page)
    tickets.issues[2]!.fixVersion = { id: VERSION_IDS.shipped, name: '1.0', state: 'released' }
    await page.goto(`${BASE}/3`)

    await page.getByRole('button', { name: 'Modifier : Version' }).click()
    await expect(page.getByLabel('Version', { exact: true }).locator('option')).toHaveText([
      'Aucune version',
      '1.1',
      '1.2',
      '1.0 (publiée)',
    ])
  })
})

test.describe('planification à la création', () => {
  test('envoie les points, la version et le sprint choisis', async ({ page }) => {
    const { tickets } = await installPlanningScreens(page)
    await page.goto(BASE)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await dialog.getByLabel('Titre (obligatoire)').fill('Estimer la migration')
    await dialog.getByLabel('Points').fill('8')
    await dialog.getByLabel('Version', { exact: true }).selectOption({ label: '1.2' })
    await dialog.getByLabel('Sprint', { exact: true }).selectOption({ label: 'Sprint 4 (actif)' })
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()

    await expect(page).toHaveURL(new RegExp(`${BASE}/5$`))
    expect(tickets.sent[`POST ${API}`]!.at(-1)).toMatchObject({
      title: 'Estimer la migration',
      points: 8,
      fixVersionId: VERSION_IDS.later,
      sprintId: SPRINT_IDS.active,
    })
    await expect(side(page).getByText('8 points')).toBeVisible()
  })

  test('refuse des points invalides sans rien envoyer, et cache le sprint pour un epic', async ({
    page,
  }) => {
    const { tickets } = await installPlanningScreens(page)
    await page.goto(BASE)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await dialog.getByLabel('Titre (obligatoire)').fill('Un ticket')
    await dialog.getByLabel('Points').fill('abc')
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()
    await expect(dialog.getByText('Les points vont de 0 à 999')).toBeVisible()
    expect(tickets.sent[`POST ${API}`]).toBeUndefined()

    await expect(dialog.getByLabel('Sprint', { exact: true })).toBeVisible()
    await dialog.getByLabel('Type').selectOption({ label: 'Epic' })
    await expect(dialog.getByLabel('Sprint', { exact: true })).toHaveCount(0)
  })

  test("n'offre pas le sprint sans la permission de les gérer", async ({ page }) => {
    await installPlanningScreens(page, WORKER_PERMISSIONS, true)
    await page.goto(BASE)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await expect(dialog.getByLabel('Version', { exact: true })).toBeVisible()
    await expect(dialog.getByLabel('Sprint', { exact: true })).toHaveCount(0)
  })
})
