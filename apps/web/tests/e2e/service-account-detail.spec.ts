import { type Page } from '@playwright/test'

import {
  ACCOUNT_IDS,
  installIntegrationsApi,
  type IntegrationsApiState,
} from '@tests/e2e/support/integrationsApi'
import { sectionOf } from '@tests/e2e/support/integrationsView'
import { installProjectsApi } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

const LIST = '/administration/comptes-de-service'
const API = '/admin/service-accounts/:id'

const open = async (
  page: Page,
  id: string = ACCOUNT_IDS.bot,
  over: Partial<IntegrationsApiState> = {},
) => {
  await installProjectsApi(page, { instancePermissions: ['instance.service_accounts.manage'] })
  const state = await installIntegrationsApi(page, over)
  await page.goto(`${LIST}/${id}`)

  return state
}

test.describe("détail d'un compte de service", () => {
  test("montre le nom, la description, un retour et le fil d'Ariane", async ({ page }) => {
    await open(page)

    await expect(page.getByRole('heading', { level: 1, name: 'Robot de livraison' })).toBeVisible()
    await expect(page.getByText('Ferme les tickets depuis la CI.').first()).toBeVisible()
    await page.getByRole('link', { name: 'Retour aux comptes de service' }).click()
    await expect(page).toHaveURL(new RegExp(`${LIST}$`))
  })

  test('un compte inconnu affiche un état « introuvable », une panne se réessaie', async ({
    page,
  }) => {
    const state = await open(page, '50000000-0000-4000-8000-0000000000aa')
    await expect(page.getByText('Compte de service introuvable')).toBeVisible()

    state.failures[`GET ${API}`] = { status: 500 }
    await page.goto(`${LIST}/${ACCOUNT_IDS.bot}`)
    await page.getByRole('button', { name: 'Réessayer' }).waitFor()
    delete state.failures[`GET ${API}`]
    await page.getByRole('button', { name: 'Réessayer' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Robot de livraison' })).toBeVisible()
  })

  test('renomme et décrit : seuls les champs changés partent', async ({ page }) => {
    const state = await open(page)
    const card = sectionOf(page, 'Informations')
    const save = card.getByRole('button', { name: 'Enregistrer' })
    await expect(save).toBeDisabled()

    await card.getByLabel('Nom').fill('Robot de publication')
    await save.click()

    await expect(
      page.getByRole('heading', { level: 1, name: 'Robot de publication' }),
    ).toBeVisible()
    expect(state.sent[`PATCH ${API}`]?.at(-1)).toEqual({ name: 'Robot de publication' })
    await card.getByLabel('Nom').fill('')
    await save.click()
    await expect(card.getByText('Donnez un nom au compte.')).toBeVisible()
  })

  test('désactive avec confirmation, puis réactive', async ({ page }) => {
    const state = await open(page)

    await page.getByRole('button', { name: 'Désactiver', exact: true }).click()
    const dialog = page.getByRole('alertdialog', { name: /Désactiver Robot de livraison/ })
    await expect(
      dialog.getByText(/Tous les jetons de ce compte cessent de fonctionner aussitôt/),
    ).toBeVisible()
    await dialog.getByRole('button', { name: 'Désactiver le compte' }).click()

    await expect(page.getByText('Désactivé').first()).toBeVisible()
    expect(state.calls[`POST ${API}/deactivate`]).toBe(1)
    await expect(page.getByRole('button', { name: 'Nouveau jeton' })).toBeDisabled()

    await page.getByRole('button', { name: 'Réactiver', exact: true }).click()
    const again = page.getByRole('dialog', { name: /Réactiver Robot de livraison/ })
    await again.getByRole('button', { name: 'Réactiver le compte' }).click()
    await expect(page.getByRole('button', { name: 'Nouveau jeton' })).toBeEnabled()
    expect(state.calls[`POST ${API}/reactivate`]).toBe(1)
  })

  test('annuler la désactivation ne change rien', async ({ page }) => {
    const state = await open(page)
    await page.getByRole('button', { name: 'Désactiver', exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Annuler' }).click()
    expect(state.calls[`POST ${API}/deactivate`]).toBeUndefined()
  })

  test('supprime un compte sans jeton actif après une simple confirmation', async ({ page }) => {
    const state = await open(page, ACCOUNT_IDS.old)

    await page.getByRole('button', { name: 'Supprimer' }).first().click()
    const dialog = page.getByRole('alertdialog', { name: /Supprimer Ancien connecteur/ })
    await expect(dialog.getByLabel(/saisir le nom/)).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Supprimer' }).click()

    await expect(page).toHaveURL(new RegExp(`${LIST}$`))
    expect(state.calls[`DELETE ${API}`]).toBe(1)
    expect(state.sent[`DELETE ${API}`]).toBeUndefined()
    await expect(page.getByRole('row', { name: /Ancien connecteur/ })).toHaveCount(0)
  })

  test('avec des jetons actifs, la suppression forcée exige de saisir le nom et révoque', async ({
    page,
  }) => {
    const state = await open(page)
    let query = ''
    page.on('request', (request) => {
      if (request.method() === 'DELETE' && request.url().includes('/service-accounts/')) {
        query = new URL(request.url()).search
      }
    })

    await page.getByRole('button', { name: 'Supprimer' }).first().click()
    const dialog = page.getByRole('alertdialog', { name: /Supprimer Robot de livraison/ })
    await expect(dialog.getByText(/encore 2 jetons actifs/)).toBeVisible()
    const confirm = dialog.getByRole('button', { name: 'Révoquer les jetons et supprimer' })
    await expect(confirm).toBeDisabled()
    await dialog.getByLabel(/saisir le nom du compte/).fill('Robot de livraison')
    await expect(confirm).toBeEnabled()
    await confirm.click()

    await expect(page).toHaveURL(new RegExp(`${LIST}$`))
    expect(query).toBe('?force=true')
    expect(state.accounts.some((a) => a.id === ACCOUNT_IDS.bot)).toBe(false)
  })

  test("un 409 « jetons actifs » inattendu s'explique dans la boîte", async ({ page }) => {
    const state = await open(page, ACCOUNT_IDS.old)
    state.failures[`DELETE ${API}`] = { status: 409, reason: 'tokens_active' }

    await page.getByRole('button', { name: 'Supprimer' }).first().click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()

    await expect(page.getByRole('alertdialog').getByText(/encore des jetons actifs/)).toBeVisible()
  })

  test("un 404 sur la désactivation s'explique", async ({ page }) => {
    const state = await open(page)
    state.failures[`POST ${API}/deactivate`] = { status: 404 }

    await page.getByRole('button', { name: 'Désactiver', exact: true }).click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Désactiver le compte' })
      .click()

    await expect(page.getByRole('alertdialog').getByText(/n'existe plus/)).toBeVisible()
  })
})
