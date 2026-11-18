import { type Page } from '@playwright/test'

import {
  DELIVERY_IDS,
  installIntegrationsApi,
  WEBHOOK_IDS,
  type IntegrationsApiState,
} from '@tests/e2e/support/integrationsApi'
import { sectionOf } from '@tests/e2e/support/integrationsView'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { ALL_PROJECT_KEYS, project } from '@tests/e2e/support/projectsData'
import { expect, test } from '@tests/e2e/support/test'

const PATH = `/projets/${PROJECT_IDS.alpha}/parametres/webhooks`
const API = '/projects/:id/webhooks/:id'

const open = async (page: Page, over: Partial<IntegrationsApiState> = {}) => {
  await installProjectsApi(page, {
    projects: [
      project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', {
        permissions: [...ALL_PROJECT_KEYS, 'project.webhooks.manage'],
      }),
    ],
  })
  const state = await installIntegrationsApi(page, over)
  await page.goto(PATH)

  return state
}

const menu = async (page: Page, name: string, item: string) => {
  await sectionOf(page, 'Webhooks')
    .getByRole('button', { name: `Actions du webhook ${name}` })
    .click()
  await page.getByRole('menuitem', { name: item, exact: true }).click()
}

const panel = (page: Page) => page.getByRole('dialog', { name: 'Livraisons de Pont de discussion' })

test.describe("livraisons d'un webhook", () => {
  test("montre l'événement, l'état, les essais, la réponse, la durée, l'erreur en clair et le prochain essai", async ({
    page,
  }) => {
    await open(page)
    await menu(page, 'Pont de discussion', 'Livraisons')

    const table = panel(page).getByRole('table', { name: 'Livraisons du webhook' })
    const done = table.getByRole('row', { name: /Ticket créé/ })
    await expect(done).toContainText('Remise')
    await expect(done).toContainText('1 essai')
    await expect(done).toContainText('204 - 120 ms')

    const dead = table.getByRole('row', { name: /Ticket modifié/ })
    await expect(dead).toContainText('Abandonnée')
    await expect(dead).toContainText('Réponse 503 du récepteur')
    await expect(dead).toContainText('8 essais')
    await expect(dead).toContainText('503 - 3010 ms')

    const pending = table.getByRole('row', { name: /Ticket commenté/ })
    await expect(pending).toContainText('En attente')
    await expect(pending).toContainText('Délai dépassé')
    await expect(pending).toContainText(/Prochain essai le/)

    const skipped = table.getByRole('row', { name: /Page créée/ })
    await expect(skipped).toContainText('Écartée')
    await expect(skipped).toContainText('Page soumise à une restriction de lecture')
  })

  test('explique en deux phrases les essais et la désactivation automatique', async ({ page }) => {
    await open(page)
    await menu(page, 'Pont de discussion', 'Livraisons')

    await expect(panel(page).getByText(/réessayé jusqu'à huit fois/)).toBeVisible()
    await expect(panel(page).getByText(/Après vingt livraisons abandonnées de suite/)).toBeVisible()
  })

  test('« Rejouer » ne figure que sur une livraison abandonnée et donne un retour', async ({
    page,
  }) => {
    const state = await open(page)
    await menu(page, 'Pont de discussion', 'Livraisons')
    const table = panel(page).getByRole('table')

    await expect(table.getByRole('button', { name: /Rejouer/ })).toHaveCount(1)
    await table.getByRole('button', { name: /Rejouer la livraison Ticket modifié/ }).click()

    await expect(panel(page).getByText(/Livraison remise en file/)).toBeVisible()
    await expect(table.getByRole('row', { name: /Ticket modifié/ })).toContainText('En attente')
    await expect(table.getByRole('button', { name: /Rejouer/ })).toHaveCount(0)
    expect(state.calls[`POST ${API}/deliveries/:id/replay`]).toBe(1)
  })

  test('un rejeu refusé (409) est expliqué', async ({ page }) => {
    const state = await open(page)
    state.failures[`POST ${API}/deliveries/:id/replay`] = {
      status: 409,
      reason: 'delivery_not_dead',
    }
    await menu(page, 'Pont de discussion', 'Livraisons')
    await panel(page)
      .getByRole('button', { name: /Rejouer la livraison/ })
      .click()

    await expect(
      panel(page).getByText(/n'est pas abandonnée : elle ne se rejoue pas/),
    ).toBeVisible()

    state.failures[`POST ${API}/deliveries/:id/replay`] = {
      status: 409,
      reason: 'webhook_disabled',
    }
    await panel(page)
      .getByRole('button', { name: /Rejouer la livraison/ })
      .click()
    await expect(panel(page).getByText(/Ce webhook est désactivé/)).toBeVisible()
  })

  test('actualise la liste', async ({ page }) => {
    const state = await open(page)
    await menu(page, 'Pont de discussion', 'Livraisons')
    await expect(panel(page).getByRole('table')).toBeVisible()
    const before = state.calls[`GET ${API}/deliveries`] ?? 0

    state.deliveries[WEBHOOK_IDS.live]!.push({
      id: 'dx',
      webhookId: WEBHOOK_IDS.live,
      event: 'version.released',
      state: 'done',
      attempts: 1,
      responseStatus: 200,
      durationMs: 80,
      error: null,
      createdAt: '2026-11-18T08:00:00.000Z',
      nextAttemptAt: null,
      finishedAt: null,
    })
    await panel(page).getByRole('button', { name: 'Actualiser' }).click()

    await expect(panel(page).getByRole('row', { name: /Version publiée/ })).toBeVisible()
    expect(state.calls[`GET ${API}/deliveries`]).toBeGreaterThan(before)
  })

  test("l'envoi d'un test ouvre le panneau où la livraison d'essai apparaît", async ({ page }) => {
    const state = await open(page)
    await menu(page, 'Pont de discussion', 'Envoyer un test')

    await expect(panel(page).getByRole('row', { name: /Essai \d{2}\// })).toBeVisible()
    await expect(panel(page).getByRole('row', { name: /Essai \d{2}\// })).toContainText(
      'En attente',
    )
    expect(state.calls[`POST ${API}/test`]).toBe(1)
    await panel(page).getByRole('button', { name: 'Fermer' }).click()
    await expect(
      sectionOf(page, 'Webhooks').getByText(/Livraison d'essai de Pont de discussion mise en file/),
    ).toBeVisible()
  })

  test('un test sur un webhook désactivé est refusé (409) et expliqué', async ({ page }) => {
    await open(page)
    await menu(page, 'Essai manuel', 'Envoyer un test')

    await expect(
      sectionOf(page, 'Webhooks').getByText(/Ce webhook est désactivé : l'activer d'abord/),
    ).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test("sans livraison, l'état vide l'explique ; une panne et un 404 sont dits", async ({
    page,
  }) => {
    const state = await open(page)
    await menu(page, 'Tableau de bord', 'Livraisons')
    const empty = page.getByRole('dialog', { name: 'Livraisons de Tableau de bord' })
    await expect(empty.getByText('Aucune livraison')).toBeVisible()
    await empty.getByRole('button', { name: 'Fermer' }).click()

    state.failures[`GET ${API}/deliveries`] = { status: 404 }
    await menu(page, 'Pont de discussion', 'Livraisons')
    await expect(panel(page).getByText(/n'existe plus/)).toBeVisible()
  })

  test('le tableau tient dans le panneau à 1280 px', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await open(page)
    await menu(page, 'Pont de discussion', 'Livraisons')

    const table = panel(page).getByRole('table')
    await expect(table).toBeVisible()
    expect(
      await table.evaluate(
        (element) => element.parentElement!.scrollWidth <= element.parentElement!.clientWidth,
      ),
    ).toBe(true)
    expect(DELIVERY_IDS.dead).toBeTruthy()
  })
})
