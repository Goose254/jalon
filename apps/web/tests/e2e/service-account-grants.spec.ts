import { type Page } from '@playwright/test'

import {
  ACCOUNT_IDS,
  installIntegrationsApi,
  type IntegrationsApiState,
} from '@tests/e2e/support/integrationsApi'
import { sectionOf } from '@tests/e2e/support/integrationsView'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

const API = '/admin/service-accounts/:id/grants'

const open = async (
  page: Page,
  id: string = ACCOUNT_IDS.bot,
  over: Partial<IntegrationsApiState> = {},
) => {
  await installProjectsApi(page, { instancePermissions: ['instance.service_accounts.manage'] })
  const state = await installIntegrationsApi(page, over)
  await page.goto(`/administration/comptes-de-service/${id}`)

  return state
}

const card = (page: Page) => sectionOf(page, 'Accords')

test.describe("accords d'un compte de service", () => {
  test('liste le rôle, la ressource avec sa clé et son nom, et dit que les pages restreintes restent invisibles', async ({
    page,
  }) => {
    await open(page)

    const table = card(page).getByRole('table', { name: 'Accords du compte de service' })
    const project = table.getByRole('row', { name: /Membre/ })
    await expect(project).toContainText('Projet')
    await expect(project).toContainText('Refonte du portail')
    await expect(project).toContainText('ALP')
    const space = table.getByRole('row', { name: /Lecteur de l'espace/ })
    await expect(space).toContainText('Espace')
    await expect(space).toContainText('WIKI')
    await expect(
      card(page).getByText(/ne voit jamais une page soumise à une restriction de lecture/),
    ).toBeVisible()
  })

  test("un compte désactivé ne reçoit plus d'accord : le bouton est inactif", async ({ page }) => {
    await open(page, ACCOUNT_IDS.old)

    await expect(card(page).getByRole('button', { name: 'Ajouter un accord' })).toBeDisabled()
    await expect(card(page).getByText(/ne reçoit plus d'accord tant qu'il l'est/)).toBeVisible()
  })

  test("ajoute un rôle de projet puis un rôle d'espace autonome", async ({ page }) => {
    const state = await open(page)

    await card(page).getByRole('button', { name: 'Ajouter un accord' }).click()
    const dialog = page.getByRole('dialog', { name: /Accorder un rôle à Robot de livraison/ })
    const role = dialog.getByRole('combobox', { name: 'Rôle' })
    await expect(role.getByRole('option', { name: 'Membre' })).toHaveCount(1)
    await expect(role.getByRole('option', { name: 'Lecteur' })).toHaveCount(0)
    await expect(role.locator('option')).toHaveCount(3)
    await expect(role.getByRole('option', { name: 'Administrateur du projet' })).toHaveCount(1)

    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText('Choisissez la ressource.')).toBeVisible()
    await expect(dialog.getByText('Choisissez un rôle.')).toBeVisible()
    expect(state.sent[`POST ${API}`]).toBeUndefined()

    await dialog
      .getByRole('combobox', { name: 'Projet' })
      .selectOption({ label: 'BET - Application mobile' })
    await role.selectOption({ label: 'Membre' })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    expect(state.sent[`POST ${API}`]?.at(-1)).toEqual({
      role: 'r-pmember',
      projectId: PROJECT_IDS.beta,
    })

    await card(page).getByRole('button', { name: 'Ajouter un accord' }).click()
    await dialog.getByText('Espace autonome').click()
    const spaces = dialog.getByRole('combobox', { name: 'Espace' })
    await expect(spaces.locator('option')).toHaveCount(2)
    await expect(spaces.getByRole('option', { name: /ALPKB/ })).toHaveCount(0)
    const roles = dialog.getByRole('combobox', { name: 'Rôle' })
    await expect(roles.getByRole('option', { name: "Lecteur de l'espace" })).toHaveCount(1)
    await expect(roles.getByRole('option', { name: 'Membre' })).toHaveCount(0)
    await spaces.selectOption({ label: 'WIKI - Wiki interne' })
    await roles.selectOption({ label: "Lecteur de l'espace" })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    expect(state.sent[`POST ${API}`]?.at(-1)).toEqual({
      role: 'r-sview',
      spaceId: '60000000-0000-4000-8000-000000000001',
    })
  })

  test('explique le refus du rôle dont on ne tient pas toutes les clés (403)', async ({ page }) => {
    const state = await open(page)
    await card(page).getByRole('button', { name: 'Ajouter un accord' }).click()
    const dialog = page.getByRole('dialog', { name: /Accorder un rôle/ })
    await dialog
      .getByRole('combobox', { name: 'Projet' })
      .selectOption({ label: 'BET - Application mobile' })
    await dialog
      .getByRole('combobox', { name: 'Rôle' })
      .selectOption({ label: 'Administrateur du projet' })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(
      dialog.getByText(/on ne peut accorder qu'un rôle dont on tient soi-même toutes les clés/),
    ).toBeVisible()
    expect(state.sent[`POST ${API}`]).toHaveLength(1)
  })

  test('explique le doublon (409) et le compte désactivé', async ({ page }) => {
    await open(page)
    await card(page).getByRole('button', { name: 'Ajouter un accord' }).click()
    const dialog = page.getByRole('dialog', { name: /Accorder un rôle/ })
    await dialog
      .getByRole('combobox', { name: 'Projet' })
      .selectOption({ label: 'ALP - Refonte du portail' })
    await dialog.getByRole('combobox', { name: 'Rôle' }).selectOption({ label: 'Membre' })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(
      dialog.getByText('Ce rôle est déjà accordé au compte sur cette ressource.'),
    ).toBeVisible()
  })

  test("un 409 « compte désactivé » et un 404 s'expliquent", async ({ page }) => {
    const state = await open(page)
    state.failures[`POST ${API}`] = { status: 409, reason: 'inactive_user' }
    await card(page).getByRole('button', { name: 'Ajouter un accord' }).click()
    const dialog = page.getByRole('dialog', { name: /Accorder un rôle/ })
    await dialog
      .getByRole('combobox', { name: 'Projet' })
      .selectOption({ label: 'BET - Application mobile' })
    await dialog.getByRole('combobox', { name: 'Rôle' }).selectOption({ label: 'Membre' })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText(/est désactivé : le réactiver d'abord/)).toBeVisible()

    state.failures[`POST ${API}`] = { status: 404 }
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText(/n'existe plus/)).toBeVisible()
  })

  test('retire un accord après confirmation ; annuler ne change rien', async ({ page }) => {
    const state = await open(page)
    const row = card(page).getByRole('row', { name: /Membre/ })

    await row.getByRole('button', { name: /Retirer le rôle Membre/ }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Retirer cet accord ?' })
    await expect(dialog.getByText(/ses jetons n'y ont plus accès/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Annuler' }).click()
    expect(state.calls[`DELETE ${API}/:id`]).toBeUndefined()

    await row.getByRole('button', { name: /Retirer le rôle Membre/ }).click()
    await dialog.getByRole('button', { name: "Retirer l'accord" }).click()
    await expect(card(page).getByRole('row', { name: /Membre/ })).toHaveCount(0)
    expect(state.calls[`DELETE ${API}/:id`]).toBe(1)
  })

  test("un compte sans accord affiche l'état vide", async ({ page }) => {
    await open(page, ACCOUNT_IDS.old)
    await expect(card(page).getByText('Aucun accord')).toBeVisible()
  })

  test('sans la gestion des rôles, la liste des rôles accordables se charge quand même', async ({
    page,
  }) => {
    const state = await open(page)
    await card(page).getByRole('button', { name: 'Ajouter un accord' }).click()
    const dialog = page.getByRole('dialog', { name: /Accorder un rôle/ })

    await expect(dialog.getByRole('combobox', { name: 'Rôle' }).locator('option')).toHaveCount(3)
    await expect(dialog.getByText(/gestion des rôles est nécessaire/)).toHaveCount(0)
    expect(state.calls['GET /admin/service-accounts/grantable-roles']).toBe(1)
    expect(state.calls['GET /admin/roles']).toBeUndefined()
  })

  test('une panne de la liste des rôles accordables se signale', async ({ page }) => {
    const state = await open(page)
    state.failures['GET /admin/service-accounts/grantable-roles'] = { status: 500 }
    await card(page).getByRole('button', { name: 'Ajouter un accord' }).click()

    await expect(
      page.getByRole('dialog').getByText("La liste des rôles n'a pas pu être chargée."),
    ).toBeVisible()
  })
})
