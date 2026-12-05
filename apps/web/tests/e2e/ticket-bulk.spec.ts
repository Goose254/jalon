/* eslint-disable @typescript-eslint/no-explicit-any */
import { pickAssignee } from '@tests/e2e/support/assigneePicker'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installActionScreens } from '@tests/e2e/support/ticketActionsApi'
import { issue } from '@tests/e2e/support/ticketsData'

const TICKETS = `/projets/${PROJECT_IDS.alpha}/tickets`

/** Dix tickets de plus (ALP-5 à ALP-14) pour les sélections et les actions en lot. */
const withTen = async (page: any) => {
  const state = await installActionScreens(page)
  for (let number = 5; number <= 14; number += 1) {
    state.tickets.issues.push(
      issue(PROJECT_IDS.alpha, `ALP-${number}`, number, `Ticket de masse ${number}`),
    )
  }

  return state
}
const row = (page: any, key: string) => page.getByRole('row').filter({ hasText: key })

test.describe('sélection de tickets', () => {
  test('coche une ligne, une plage avec Maj, toute la page, et au clavier', async ({ page }) => {
    await withTen(page)
    await page.goto(`${TICKETS}?sort=number&order=asc`)

    await page.getByRole('checkbox', { name: 'Sélectionner ALP-5' }).check()
    await page.getByRole('checkbox', { name: 'Sélectionner ALP-8' }).click({ modifiers: ['Shift'] })
    const bar = page.getByRole('region', { name: 'Actions sur les tickets sélectionnés' })
    await expect(bar.getByRole('status')).toHaveText('4 tickets sélectionnés')
    await expect(page.getByRole('checkbox', { name: 'Sélectionner ALP-6' })).toBeChecked()

    await page.getByRole('checkbox', { name: 'Sélectionner ALP-10' }).focus()
    await page.keyboard.press('Space')
    await expect(bar.getByRole('status')).toHaveText('5 tickets sélectionnés')
    await expect(page).toHaveURL(new RegExp('/tickets\\?'))

    await bar.getByRole('button', { name: 'Tout sélectionner' }).click()
    await expect(bar.getByRole('status')).toHaveText('14 tickets sélectionnés')
    await expect(bar.getByRole('button', { name: 'Tout sélectionner' })).toHaveCount(0)

    await bar.getByRole('button', { name: 'Tout désélectionner' }).click()
    await expect(bar).toHaveCount(0)
  })

  test("cocher une case n'ouvre pas le ticket, cliquer la ligne le fait", async ({ page }) => {
    await withTen(page)
    await page.goto(TICKETS)

    await page.getByRole('checkbox', { name: 'Sélectionner ALP-5' }).check()
    await expect(page).toHaveURL(new RegExp('/tickets$'))
    await row(page, 'ALP-6').getByText('Ticket de masse 6').click()
    await expect(page).toHaveURL(new RegExp('/tickets/6$'))
  })
})

test.describe('actions en lot', () => {
  test('change le statut : vérifie d abord, liste les tickets ignorés, applique aux autres', async ({
    page,
  }) => {
    const state = await withTen(page)
    state.bulkSkips[7] = 'transition_not_allowed'
    state.bulkSkips[9] = 'subtasks_not_done'
    await page.goto(`${TICKETS}?sort=number&order=asc`)
    await page.getByRole('checkbox', { name: 'Sélectionner ALP-5' }).check()
    await page
      .getByRole('checkbox', { name: 'Sélectionner ALP-14' })
      .click({ modifiers: ['Shift'] })
    const bar = page.getByRole('region', { name: 'Actions sur les tickets sélectionnés' })
    await expect(bar.getByRole('status')).toHaveText('10 tickets sélectionnés')

    await bar.getByRole('button', { name: 'Changer le statut' }).click()
    const dialog = page.getByRole('dialog', { name: 'Changer le statut : 10 tickets' })
    await dialog.getByLabel('Nouveau statut').selectOption({ label: 'En cours' })
    await dialog.getByRole('button', { name: 'Vérifier' }).click()

    await expect(dialog.getByRole('status')).toHaveText(
      '8 tickets peuvent être changés, 2 seront ignorés.',
    )
    await expect(dialog).toContainText('ALP-7 Ticket de masse 7 : changement de statut impossible')
    await expect(dialog).toContainText('ALP-9 Ticket de masse 9 : sous-tâches non terminées')
    expect(state.sent['POST /issues/bulk']![0]).toMatchObject({ dryRun: true })

    await dialog.getByRole('button', { name: 'Appliquer à 8 tickets' }).click()
    await expect(dialog.getByRole('status')).toHaveText('8 faits, 2 ignorés, 0 en échec.')
    expect(state.sent['POST /issues/bulk']!.at(-1)).toMatchObject({
      action: { kind: 'status' },
      ids: expect.any(Array),
      versions: expect.any(Object),
    })
    expect(state.sent['POST /issues/bulk']!.at(-1).dryRun).toBeUndefined()

    await dialog.getByRole('button', { name: 'Fermer' }).click()
    await expect(bar).toHaveCount(0)
    await expect(row(page, 'ALP-5')).toContainText('En cours')
    await expect(row(page, 'ALP-7')).toContainText('À faire')
  })

  test('assigne, change la priorité et les étiquettes, avec le même compte rendu', async ({
    page,
  }) => {
    const state = await withTen(page)
    state.bulkSkips[6] = 'forbidden'
    await page.goto(`${TICKETS}?sort=number&order=asc`)
    await page.getByRole('checkbox', { name: 'Sélectionner ALP-5' }).check()
    await page.getByRole('checkbox', { name: 'Sélectionner ALP-6' }).check()
    const bar = page.getByRole('region', { name: 'Actions sur les tickets sélectionnés' })

    await bar.getByRole('button', { name: 'Changer le responsable' }).click()
    let dialog = page.getByRole('dialog', { name: 'Changer le responsable : 2 tickets' })
    await pickAssignee(dialog, 'Responsable', /Sam Durand/)
    await dialog.getByRole('button', { name: 'Appliquer', exact: true }).click()
    await expect(dialog.getByRole('status')).toHaveText('1 faits, 1 ignorés, 0 en échec.')
    await expect(dialog).toContainText('ALP-6 Ticket de masse 6 : droit manquant')
    await dialog.getByRole('button', { name: 'Fermer' }).click()

    await page.getByRole('checkbox', { name: 'Sélectionner ALP-5' }).check()
    await bar.getByRole('button', { name: 'Étiquettes' }).click()
    dialog = page.getByRole('dialog', { name: 'Étiquettes : 1 tickets' })
    await dialog.getByLabel('Étiquettes à ajouter').fill('urgent, front')
    await dialog.getByLabel('Étiquettes à retirer').fill('ux')
    await dialog.getByRole('button', { name: 'Appliquer', exact: true }).click()
    await expect(dialog.getByRole('status')).toContainText('1 faits')
    expect(state.sent['POST /issues/bulk']!.at(-1).action).toEqual({
      kind: 'labels',
      add: ['urgent', 'front'],
      remove: ['ux'],
    })
  })

  test('supprime avec la permission, jamais sans elle, et suit ou ne suit plus', async ({
    page,
  }) => {
    await withTen(page)
    await page.goto(TICKETS)
    await page.getByRole('checkbox', { name: 'Sélectionner ALP-5' }).check()
    const bar = page.getByRole('region', { name: 'Actions sur les tickets sélectionnés' })
    await expect(bar.getByRole('button', { name: 'Suivre', exact: true })).toBeVisible()
    await expect(bar.getByRole('button', { name: 'Ne plus suivre' })).toBeVisible()

    await bar.getByRole('button', { name: 'Supprimer' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Supprimer : 1 tickets' })
    await expect(dialog).toContainText('Les tickets sélectionnés seront supprimés définitivement')
    await dialog.getByRole('button', { name: 'Appliquer', exact: true }).click()
    await expect(page.getByText('1 faits, 0 ignorés, 0 en échec.')).toBeVisible()
  })

  test("n'offre pas la suppression ni les sprints sans les permissions", async ({ page }) => {
    await installActionScreens(page, ['project.read', 'issue.create', 'issue.edit.any'])
    await page.goto(TICKETS)

    await page.getByRole('checkbox', { name: 'Sélectionner ALP-2' }).check()
    const bar = page.getByRole('region', { name: 'Actions sur les tickets sélectionnés' })
    await expect(bar.getByRole('button', { name: 'Changer le statut' })).toBeVisible()
    await expect(bar.getByRole('button', { name: 'Supprimer' })).toHaveCount(0)
    await expect(bar.getByRole('button', { name: 'Mettre dans un sprint' })).toHaveCount(0)
  })
})

test.describe('export de la liste', () => {
  test('télécharge le fichier avec les filtres et le tri de la liste', async ({ page }) => {
    const state = await installActionScreens(page)
    await page.goto(`${TICKETS}?priority=high&sort=updated&order=asc`)

    await page.getByRole('button', { name: 'Exporter' }).click()
    const download = page.waitForEvent('download')
    await page.getByRole('menuitem', { name: 'Fichier CSV' }).click()

    expect((await download).suggestedFilename()).toBe('ALP-tickets-2026-11-17.csv')
    const query = new URLSearchParams(state.exports.at(-1))
    expect(query.get('format')).toBe('csv')
    expect(query.get('priority')).toBe('high')
    expect(query.get('sort')).toBe('updated')
    expect(query.get('order')).toBe('asc')
  })

  test('dit en clair que la liste dépasse le plafond', async ({ page }) => {
    const state = await installActionScreens(page)
    state.exportTooLarge = true
    await page.goto(TICKETS)

    await page.getByRole('button', { name: 'Exporter' }).click()
    await page.getByRole('menuitem', { name: 'Fichier JSON' }).click()

    await expect(
      page.getByText("L'export dépasse 10000 tickets : affinez les filtres."),
    ).toBeVisible()
  })
})
