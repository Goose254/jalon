/* eslint-disable @typescript-eslint/no-explicit-any */
import { pickAssignee } from '@tests/e2e/support/assigneePicker'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'
import { PEOPLE, TYPE_IDS } from '@tests/e2e/support/ticketsData'

const ISSUES = `POST /projects/${PROJECT_IDS.alpha}/issues`

test.describe('création', () => {
  test('exige le champ obligatoire du type, puis ouvre le ticket créé', async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await expect(dialog.getByLabel('Client')).toHaveCount(0)
    await dialog.getByLabel('Type').selectOption({ label: 'Bug' })
    await expect(dialog.getByLabel('Client (obligatoire)')).toBeVisible()

    await dialog.getByLabel('Titre (obligatoire)').fill('Le bouton ne répond pas')
    await dialog.getByRole('textbox', { name: 'Description' }).click()
    await page.keyboard.type('Cliquer deux fois sur Enregistrer.')
    await dialog.getByLabel('Priorité').selectOption({ label: 'Haute' })
    await pickAssignee(dialog, 'Responsable', /Sam Durand/)
    await dialog.getByLabel('Étiquettes').fill('front, urgent')
    await dialog.getByLabel('Environnement').selectOption({ label: 'Recette' })

    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()
    await expect(dialog.getByText('Ce champ est obligatoire.')).toBeVisible()
    expect(state.sent[ISSUES]).toBeUndefined()

    await dialog.getByLabel('Client (obligatoire)').fill('Société Exemple')
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()

    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets/5$`))
    await expect(
      page.getByRole('heading', { level: 1, name: 'Le bouton ne répond pas' }),
    ).toBeVisible()
    const sent = state.sent[ISSUES]!.at(-1) as Record<string, any>
    expect(sent).toMatchObject({
      typeId: TYPE_IDS.bug,
      title: 'Le bouton ne répond pas',
      priority: 'high',
      assigneeId: PEOPLE.sam.id,
      labels: ['front', 'urgent'],
      custom: { client: 'Société Exemple' },
    })
    expect(sent['description'].content[0].content[0].text).toBe(
      'Cliquer deux fois sur Enregistrer.',
    )
  })

  test('montre sous le champ le refus required_field_missing du serveur', async ({ page }) => {
    await installTicketScreens(page)
    await page.route(`**/api/projects/${PROJECT_IDS.alpha}/issues`, (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 409,
              message: 'Conflict',
              reason: 'required_field_missing',
              fields: ['estimation'],
            }),
          })
        : route.fallback(),
    )
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await dialog.getByLabel('Titre (obligatoire)').fill('Une tâche')
    await dialog.getByLabel('Titre (obligatoire)').press('Enter')

    await expect(dialog.getByText('Ce champ est obligatoire.')).toBeVisible()
    await expect(dialog).toBeVisible()
  })

  test('refuse un titre vide sans rien envoyer et se ferme avec Échap', async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()
    await expect(dialog.getByText('Le titre est obligatoire.')).toBeVisible()
    expect(state.sent[ISSUES]).toBeUndefined()

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })

  test('propose les epics du projet comme parent', async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await dialog.getByLabel('Titre (obligatoire)').fill('Sous-tâche')
    await dialog.getByLabel('Epic parent').selectOption({ label: "ALP-1 Refonte de l'accueil" })
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()

    await expect(page).toHaveURL(/\/tickets\/5$/)
    expect(state.sent[ISSUES]!.at(-1)).toMatchObject({
      parentId: '80000000-0000-4000-8000-000000000001',
    })
  })
})
