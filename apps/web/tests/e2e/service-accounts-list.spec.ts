import { type Page } from '@playwright/test'

import {
  ACCOUNT_IDS,
  installIntegrationsApi,
  type IntegrationsApiState,
} from '@tests/e2e/support/integrationsApi'
import { token } from '@tests/e2e/support/integrationsData'
import { installProjectsApi } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

const PATH = '/administration/comptes-de-service'
const API = '/admin/service-accounts'

const open = async (
  page: Page,
  permissions: string[] = ['instance.service_accounts.manage'],
  over: Partial<IntegrationsApiState> = {},
) => {
  await installProjectsApi(page, { instancePermissions: permissions })
  const state = await installIntegrationsApi(page, { instancePermissions: permissions, ...over })
  await page.goto(PATH)

  return state
}

test.describe('administration des comptes de service', () => {
  test("l'entrée de navigation et la page exigent la permission d'instance", async ({ page }) => {
    await open(page, ['instance.projects.create'])

    await expect(page).not.toHaveURL(/comptes-de-service/)
    await expect(page.getByRole('link', { name: 'Comptes de service' })).toHaveCount(0)
  })

  test("avec la permission, l'entrée mène à la liste", async ({ page }) => {
    await installProjectsApi(page, { instancePermissions: ['instance.service_accounts.manage'] })
    await installIntegrationsApi(page)
    await page.goto('/projets')

    await page.getByRole('link', { name: 'Comptes de service' }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Comptes de service' })).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`${PATH}$`))
  })

  test("liste le nom, l'état, les accords, les jetons actifs, l'échéance et la dernière utilisation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await open(page)

    const table = page.getByRole('table', { name: 'Comptes de service' })
    const bot = table.getByRole('row', { name: /Robot de livraison/ })
    await expect(bot).toContainText('Ferme les tickets depuis la CI.')
    await expect(bot).toContainText('Actif')
    await expect(bot).toContainText('2 accords')
    await expect(bot).toContainText('2 jetons')
    await expect(bot.getByText(/Expire dans \d+ jours/)).toBeVisible()
    await expect(bot).toContainText(/hier|aujourd'hui|il y a/)

    const old = table.getByRole('row', { name: /Ancien connecteur/ })
    await expect(old).toContainText('Désactivé')
    await expect(old).toContainText('0 accord')
    await expect(old).toContainText('Aucun jeton')
    await expect(old).toContainText('Jamais utilisé')
    expect(
      await table.evaluate(
        (element) => element.parentElement!.scrollWidth <= element.parentElement!.clientWidth,
      ),
    ).toBe(true)
  })

  test("lit les accords, l'échéance et la dernière utilisation dans la liste, sans requête par ligne", async ({
    page,
  }) => {
    const state = await open(page)

    await expect(page.getByRole('row', { name: /Robot de livraison/ })).toContainText('2 accords')
    expect(state.calls[`GET ${API}`]).toBe(1)
    expect(state.calls[`GET ${API}/:id/grants`]).toBeUndefined()
    expect(state.calls[`GET ${API}/:id/tokens`]).toBeUndefined()
  })

  test("un compte dont tous les jetons ont expiré n'annonce aucune échéance", async ({ page }) => {
    await open(page, undefined, {
      tokens: {
        [ACCOUNT_IDS.bot]: [],
        [ACCOUNT_IDS.old]: [
          token('tx', 'périmé', { expiresAt: '2026-01-01T00:00:00.000Z', state: 'expired' }),
        ],
      },
    })

    await expect(page.getByRole('row', { name: /Ancien connecteur/ })).toContainText('Aucun jeton')
  })

  test("crée un compte : le dialogue explique ce qu'est un compte de service puis ouvre son détail", async ({
    page,
  }) => {
    const state = await open(page)

    await page.getByRole('button', { name: 'Nouveau compte de service' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau compte de service' })
    await expect(dialog.getByText(/pas de mot de passe, ne peut pas se connecter/)).toBeVisible()

    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(dialog.getByText('Donnez un nom au compte.')).toBeVisible()
    expect(state.sent[`POST ${API}`]).toBeUndefined()

    await dialog.getByLabel('Nom').fill('Synchronisation RH')
    await dialog.getByLabel('Description').fill('Importe les arrivées.')
    await dialog.getByRole('button', { name: 'Créer' }).click()

    await expect(page).toHaveURL(new RegExp(`${PATH}/[0-9a-f-]+$`))
    await expect(page.getByRole('heading', { level: 1, name: 'Synchronisation RH' })).toBeVisible()
    expect(state.sent[`POST ${API}`]?.at(-1)).toEqual({
      name: 'Synchronisation RH',
      description: 'Importe les arrivées.',
    })
  })

  test("la liste vide propose d'en créer un, une panne se réessaie, un 403 le dit", async ({
    page,
  }) => {
    const state = await open(page, undefined, { accounts: [] })
    await expect(page.getByText('Aucun compte de service')).toBeVisible()

    state.failures[`GET ${API}`] = { status: 500 }
    await page.reload()
    await expect(
      page.getByText(/n'a pas pu être chargé|Une erreur est survenue|erreur/i).first(),
    ).toBeVisible()
    delete state.failures[`GET ${API}`]
    await page.getByRole('button', { name: 'Réessayer' }).click()
    await expect(page.getByText('Aucun compte de service')).toBeVisible()

    state.failures[`GET ${API}`] = { status: 403 }
    await page.reload()
    await expect(page.getByText(/accès|droits/i).first()).toBeVisible()
  })
})
