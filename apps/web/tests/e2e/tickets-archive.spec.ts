import type { Page } from '@playwright/test'

import { seedPlanningIssues } from '@tests/e2e/support/planningApi'
import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { ACTION_PERMISSIONS, installActionScreens } from '@tests/e2e/support/ticketActionsApi'
import { installTicketsApi } from '@tests/e2e/support/ticketsApi'
import { issue, STATUS_IDS, statusRef } from '@tests/e2e/support/ticketsData'

const TICKETS = `/projets/${PROJECT_IDS.alpha}/tickets`
const BOARD = `/projets/${PROJECT_IDS.alpha}/tableau`
const ARCHIVER = [...ACTION_PERMISSIONS, 'issue.archive']

/** Quatre tickets terminés (ALP-5 à ALP-8) en plus de ceux du projet fictif. */
const withDone = async (page: Page) => {
  const state = await installActionScreens(page, ARCHIVER)
  for (let number = 5; number <= 8; number += 1) {
    state.tickets.issues.push(
      issue(PROJECT_IDS.alpha, `ALP-${number}`, number, `Ticket terminé ${number}`, {
        status: statusRef(STATUS_IDS.done),
      }),
    )
  }
  // Archivage et restauration d'un ticket : le faux serveur reprend ce que le vrai écrit.
  await page.route(/\/api\/projects\/[^/]+\/issues\/\d+\/(archive|restore)$/, async (route) => {
    const [, number, action] = /issues\/(\d+)\/(archive|restore)$/.exec(route.request().url())!
    const found = state.tickets.issues.find((entry) => entry.number === Number(number))!
    ;(state.sent[`POST /issues/${number}/${action}`] ??= []).push(
      JSON.parse(route.request().postData() ?? '{}'),
    )
    found.archivedAt = action === 'archive' ? '2026-12-03T09:00:00.000Z' : null
    found.version += 1
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(found),
    })
  })

  return state
}
const bar = (page: Page) =>
  page.getByRole('region', { name: 'Actions sur les tickets sélectionnés' })

test.describe('archivage des tickets terminés', () => {
  test("archive à la main un ticket terminé, qui devient lisible seul, puis le désarchive d'un clic", async ({
    page,
  }) => {
    const state = await withDone(page)
    await page.goto(`${TICKETS}/6`)

    await page.getByRole('button', { name: 'Actions sur le ticket' }).click()
    await page.getByRole('menuitem', { name: 'Archiver' }).click()

    await expect(page.getByText('Ticket archivé.')).toBeVisible()
    await expect(page.getByText(/il est en lecture seule/)).toContainText('« Terminé »')
    expect(state.sent['POST /issues/6/archive']).toEqual([{ version: 1 }])
    await page.getByRole('button', { name: 'Désarchiver' }).click()
    await expect(page.getByText('Ticket archivé.')).toHaveCount(0)
    expect(state.sent['POST /issues/6/restore']).toEqual([{ version: 2 }])
  })

  test("un ticket qui n'est pas terminé ne propose pas d'archiver", async ({ page }) => {
    await withDone(page)
    await page.goto(`${TICKETS}/3`)

    await page.getByRole('button', { name: 'Actions sur le ticket' }).click()

    await expect(page.getByRole('menuitem', { name: 'Archiver' })).toHaveCount(0)
  })

  test('archive en lot depuis la barre de sélection, puis les retrouve par le filtre « Archivés »', async ({
    page,
  }) => {
    const state = await withDone(page)
    await page.goto(`${TICKETS}?sort=number&order=asc`)
    await page.getByRole('checkbox', { name: 'Sélectionner ALP-5' }).check()
    await page.getByRole('checkbox', { name: 'Sélectionner ALP-6' }).check()

    await bar(page).getByRole('button', { name: 'Archiver', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Archiver : 2 tickets' })
    await expect(dialog).toContainText('seront archivés')
    await dialog.getByRole('button', { name: 'Appliquer' }).click()

    await expect(dialog.getByRole('status')).toHaveText('2 faits, 0 ignorés, 0 en échec.')
    expect(state.sent['POST /issues/bulk']?.at(-1)).toMatchObject({ action: { kind: 'archive' } })
    await dialog.getByRole('button', { name: 'Fermer' }).click()
    await expect(page.getByRole('row').filter({ hasText: 'ALP-5' })).toHaveCount(0)
    await expect(page.getByRole('row').filter({ hasText: 'ALP-7' })).toHaveCount(1)

    await page.getByRole('button', { name: /Plus de filtres/ }).click()
    await page.getByLabel('Archivés', { exact: true }).selectOption({ label: 'Archivés seuls' })
    await page.getByRole('button', { name: 'Afficher les résultats' }).click()

    await expect(page).toHaveURL(/archived=only/)
    const archived = page.getByRole('row').filter({ hasText: 'ALP-5' })
    await expect(archived).toContainText('archivé')
    await expect(page.getByRole('row').filter({ hasText: 'ALP-7' })).toHaveCount(0)
    await page.getByRole('checkbox', { name: 'Sélectionner ALP-5' }).check()
    await expect(bar(page).getByRole('button', { name: 'Désarchiver' })).toBeVisible()
    await expect(bar(page).getByRole('button', { name: 'Archiver', exact: true })).toHaveCount(0)
  })

  test('le tableau replie les tickets terminés anciens, les compte et les archive après confirmation', async ({
    page,
  }) => {
    const { planning } = await installBoardScreens(page, {
      permissions: ['project.read', 'issue.edit.any', 'issue.transition', 'issue.archive'],
      planning: { older: { [STATUS_IDS.done]: 12 } },
    })
    await page.route(
      `**/api/projects/${PROJECT_IDS.alpha}/issues/bulk/archive-done`,
      async (route) => {
        ;(planning.sent['POST archive-done'] ??= []).push(JSON.parse(route.request().postData()!))
        planning.older = {}
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: '{"archived":12}',
        })
      },
    )
    await page.goto(BOARD)

    const done = page.getByRole('region', { name: /^Terminé/ })
    await expect(done.getByRole('listitem')).toHaveCount(1)
    await expect(page.getByText('12 tickets plus anciens')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Voir dans la liste' })).toHaveAttribute(
      'href',
      `${TICKETS}?status=${STATUS_IDS.done}&doneBefore=2026-11-19`,
    )

    await page.getByRole('button', { name: 'Archiver les tickets terminés' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText(
      'Ces 12 tickets terminés depuis plus de 14 jours seront archivés',
    )
    await dialog.getByRole('button', { name: 'Archiver les 12 tickets' }).click()

    await expect(page.getByText('12 tickets plus anciens')).toHaveCount(0)
    expect(planning.sent['POST archive-done']).toEqual([{ statusId: STATUS_IDS.done, days: 14 }])
  })

  test("sans le droit d'archiver, la colonne compte les anciens mais ne propose pas de les archiver", async ({
    page,
  }) => {
    await installBoardScreens(page, {
      permissions: ['project.read', 'issue.edit.any'],
      planning: { older: { [STATUS_IDS.done]: 3 } },
    })
    await page.goto(BOARD)

    await expect(page.getByText('3 tickets plus anciens')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Archiver les tickets terminés' })).toHaveCount(0)
  })

  test('le backlog propose « Sélectionner les N résultats » au-delà des lignes chargées', async ({
    page,
  }) => {
    const { planning } = await installBoardScreens(page, {
      permissions: ['project.read', 'issue.edit.any', 'issue.transition'],
      planning: { pageSize: 2, issues: seedPlanningIssues() },
    })
    await installTicketsApi(page, { issues: planning.issues })
    await page.goto(`/projets/${PROJECT_IDS.alpha}/backlog`)

    await page.getByRole('checkbox', { name: /Sélectionner ALP-1/ }).check()
    const region = bar(page)
    await expect(region.getByRole('status')).toHaveText('1 ticket sélectionné')
    await region.getByRole('button', { name: 'Sélectionner les 5 résultats' }).click()

    await expect(region.getByRole('status')).toHaveText('5 tickets sélectionnés')
    await expect(region.getByRole('button', { name: /Sélectionner les 5 résultats/ })).toHaveCount(
      0,
    )
  })

  test("le réglage d'archivage automatique de la page workflow part au serveur", async ({
    page,
  }) => {
    const state = await installActionScreens(page, [...ARCHIVER, 'project.workflow.manage'])
    let sent: unknown = null
    await page.route(
      `**/api/projects/${PROJECT_IDS.alpha}/workflow/auto-archive`,
      async (route) => {
        sent = JSON.parse(route.request().postData()!)
        await route.fulfill({ status: 204 })
      },
    )
    expect(state).toBeDefined()
    await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres/workflow`)

    const select = page.getByLabel('Archiver automatiquement les tickets terminés depuis')
    await expect(select).toHaveValue('')
    await select.selectOption({ label: '30 jours' })

    await expect.poll(() => sent).toEqual({ days: 30 })
  })
})
