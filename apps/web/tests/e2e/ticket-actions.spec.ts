/* eslint-disable @typescript-eslint/no-explicit-any */
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installActionScreens, subtaskOf } from '@tests/e2e/support/ticketActionsApi'
import { TYPE_IDS } from '@tests/e2e/support/ticketsData'

const TICKETS = `/projets/${PROJECT_IDS.alpha}/tickets`

test.describe('dupliquer un ticket', () => {
  test('propose les éléments à reprendre, prérempli « Copie de », puis ouvre la copie', async ({
    page,
  }) => {
    const state = await installActionScreens(page)
    const source = state.tickets.issues.find((i) => i.number === 2)!
    state.tickets.issues.push(subtaskOf(source, 5, 'Détail à copier'))
    await page.goto(`${TICKETS}/2`)

    await page.getByRole('button', { name: 'Actions sur le ticket' }).click()
    await page.getByRole('menuitem', { name: 'Dupliquer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Dupliquer ALP-2' })
    await expect(dialog.getByLabel('Titre de la copie')).toHaveValue('Copie de Page de connexion')
    await expect(dialog).toContainText("Les commentaires et l'historique ne le sont jamais")
    await expect(dialog.getByLabel('Les étiquettes')).toBeChecked()
    await expect(dialog.getByLabel('Le responsable')).not.toBeChecked()
    await expect(dialog.getByLabel('Les pièces jointes')).not.toBeChecked()

    await dialog.getByLabel('Titre de la copie').fill('Copie de la connexion')
    await dialog.getByLabel('Les liens').check()
    await dialog.getByRole('button', { name: 'Dupliquer' }).click()

    await expect(page).toHaveURL(new RegExp('/tickets/6$'))
    await expect(
      page.getByRole('heading', { level: 1, name: 'Copie de la connexion' }),
    ).toBeVisible()
    expect(state.sent['POST /issues/2/clone']![0]).toMatchObject({
      title: 'Copie de la connexion',
      copy: { labels: true, subtasks: true, links: true, assignee: false, attachments: false },
    })
  })

  test('est absent du menu pour qui ne peut pas créer de tickets', async ({ page }) => {
    await installActionScreens(page, ['project.read', 'issue.comment'])
    await page.goto(`${TICKETS}/2`)

    await expect(page.getByRole('button', { name: 'Actions sur le ticket' })).toHaveCount(0)
  })
})

test.describe('déplacer un ticket vers un autre projet', () => {
  test('montre la correspondance, demande de choisir un type sans équivalent et de confirmer les valeurs abandonnées', async ({
    page,
  }) => {
    const state = await installActionScreens(page)
    await page.goto(`${TICKETS}/4`)

    await page.getByRole('button', { name: 'Actions sur le ticket' }).click()
    await page.getByRole('menuitem', { name: 'Déplacer vers un autre projet' }).click()
    const dialog = page.getByRole('dialog', { name: 'Déplacer ALP-4' })
    await dialog
      .getByLabel('Projet de destination')
      .selectOption({ label: 'BET Application mobile' })

    await expect(dialog.getByLabel('Type de destination pour Bug')).toBeVisible()
    await expect(dialog.getByText('À choisir')).toBeVisible()
    await expect(dialog.getByLabel('Statut de destination pour À faire')).toHaveValue('c1')
    await expect(dialog.getByText('Même nom')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Déplacer', exact: true })).toBeDisabled()

    await dialog.getByLabel('Type de destination pour Bug').selectOption({ label: 'Défaut' })
    await expect(dialog.getByText('Valeurs de champs abandonnées')).toBeVisible()
    await expect(dialog).toContainText('ALP-4 : Client = « Société Exemple »')
    await expect(dialog.getByRole('button', { name: 'Déplacer', exact: true })).toBeDisabled()

    await dialog.getByLabel("J'accepte d'abandonner ces valeurs").check()
    await dialog.getByRole('button', { name: 'Déplacer', exact: true }).click()

    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.beta}/tickets/9$`))
    const move = state.sent['POST /issues/4/move']!.at(-1)
    expect(move).toMatchObject({
      targetProjectId: PROJECT_IDS.beta,
      typeMap: { [TYPE_IDS.bug]: 'b3' },
      confirmDrops: true,
      version: 1,
    })
    expect(state.sent['POST /issues/4/move/preview']!.length).toBeGreaterThanOrEqual(2)
  })

  test("l'ancienne adresse du ticket mène à la nouvelle", async ({ page }) => {
    const state = await installActionScreens(page)
    await page.goto(`${TICKETS}/3`)
    await page.getByRole('button', { name: 'Actions sur le ticket' }).click()
    await page.getByRole('menuitem', { name: 'Déplacer vers un autre projet' }).click()
    const dialog = page.getByRole('dialog', { name: 'Déplacer ALP-3' })
    await dialog
      .getByLabel('Projet de destination')
      .selectOption({ label: 'BET Application mobile' })
    await dialog.getByRole('button', { name: 'Déplacer', exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.beta}/tickets/9$`))
    expect(state.sent['POST /issues/3/move']).toHaveLength(1)

    await page.route(`**/api/projects/${PROJECT_IDS.alpha}/issues/3`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...(state.tickets.issues[0] as any),
          id: '80000000-0000-4000-8000-000000000003',
          key: 'BET-9',
          number: 9,
          projectId: PROJECT_IDS.beta,
          title: 'Mettre à jour la documentation',
        }),
      }),
    )
    await page.goto(`${TICKETS}/3`)

    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.beta}/tickets/9$`))
  })

  test('est absent du menu sans la permission de déplacer', async ({ page }) => {
    await installActionScreens(page, ['project.read', 'issue.create', 'issue.edit.any'])
    await page.goto(`${TICKETS}/2`)

    await page.getByRole('button', { name: 'Actions sur le ticket' }).click()
    await expect(page.getByRole('menuitem', { name: 'Dupliquer' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Déplacer vers un autre projet' })).toHaveCount(
      0,
    )
  })
})
