import type { Page } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'
import { PEOPLE } from '@tests/e2e/support/ticketsData'

const BASE = `/projets/${PROJECT_IDS.alpha}`

/** Les personnes désignables portent Ada sous l'identifiant de sa session, comme le fait l'API. */
const servePeople = async (page: Page): Promise<void> => {
  await page.route(`**/api/projects/${PROJECT_IDS.alpha}/people**`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ people: [PEOPLE.ada, PEOPLE.sam] }),
    }),
  )
}

const assigneeValue = (page: Page) =>
  page.locator('dd', { has: page.getByRole('button', { name: 'Modifier : Responsable' }) })

test.describe("M'assigner", () => {
  test('sur un ticket sans responsable, un clic assigne Ada', async ({ page }) => {
    const state = await installTicketScreens(page)
    await servePeople(page)
    await page.goto(`${BASE}/tickets/4`)

    await page.getByRole('button', { name: "M'assigner", exact: true }).click()

    await expect(assigneeValue(page)).toContainText('Ada Admin')
    const sent = state.sent[`PATCH /projects/${PROJECT_IDS.alpha}/issues/4`]!.at(-1)
    expect(sent).toMatchObject({ assigneeId: PEOPLE.ada.id })
    await expect(page.getByRole('button', { name: "M'assigner", exact: true })).toHaveCount(0)
  })

  test('un ticket déjà assigné à Ada ne propose rien', async ({ page }) => {
    await installTicketScreens(page)
    await servePeople(page)
    await page.goto(`${BASE}/tickets/3`)

    await expect(assigneeValue(page)).toContainText('Ada Admin')
    await expect(page.getByRole('button', { name: "M'assigner", exact: true })).toHaveCount(0)
  })

  test("dans la création, l'option épinglée en tête choisit Ada", async ({ page }) => {
    const state = await installTicketScreens(page)
    await servePeople(page)
    await page.goto(`${BASE}/tickets`)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    const assignee = dialog.getByLabel('Responsable')
    await expect(assignee.locator('option').first()).toHaveText("M'assigner : Ada Admin (moi)")
    await assignee.selectOption({ label: "M'assigner : Ada Admin (moi)" })
    await expect(dialog.getByRole('button', { name: "M'assigner", exact: true })).toHaveCount(0)

    await dialog.getByLabel('Titre (obligatoire)').fill('Relire la page')
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()

    await expect(page).toHaveURL(new RegExp(`${BASE}/tickets/5$`))
    expect(state.sent[`POST /projects/${PROJECT_IDS.alpha}/issues`]!.at(-1)).toMatchObject({
      assigneeId: PEOPLE.ada.id,
    })
  })

  test('dans la création, le bouton assigne Ada sans ouvrir la liste', async ({ page }) => {
    await installTicketScreens(page)
    await servePeople(page)
    await page.goto(`${BASE}/tickets`)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await dialog.getByRole('button', { name: "M'assigner", exact: true }).click()

    await expect(dialog.getByLabel('Responsable')).toHaveValue(PEOPLE.ada.id)
  })

  test('le filtre « Moi » de la liste demande les tickets de la personne connectée', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await servePeople(page)
    await page.goto(`${BASE}/tickets`)

    const filters = page.getByRole('search', { name: 'Filtrer les tickets' })
    const request = page.waitForRequest(
      (req) =>
        req.method() === 'GET' &&
        new URL(req.url()).pathname === `/api/projects/${PROJECT_IDS.alpha}/issues` &&
        new URL(req.url()).searchParams.get('assignee') === 'me',
    )
    await filters.getByLabel('Responsable').selectOption({ label: 'Moi' })

    await request
    const table = page.getByRole('table', { name: 'Tickets du projet' })
    await expect(table.getByText('Mettre à jour la documentation')).toBeVisible()
    await expect(table.getByText('Page de connexion')).toHaveCount(0)
  })

  test('la touche i assigne Ada sur la fiche', async ({ page }) => {
    const state = await installTicketScreens(page)
    await servePeople(page)
    await page.goto(`${BASE}/tickets/4`)
    await expect(page.getByRole('button', { name: "M'assigner", exact: true })).toBeVisible()

    await page.locator('body').press('i')

    await expect(assigneeValue(page)).toContainText('Ada Admin')
    expect(state.sent[`PATCH /projects/${PROJECT_IDS.alpha}/issues/4`]!.at(-1)).toMatchObject({
      assigneeId: PEOPLE.ada.id,
    })
  })
})
