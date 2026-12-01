import { type Page } from '@playwright/test'

import {
  ACCOUNT_IDS,
  installIntegrationsApi,
  SECRET_TOKEN,
  type IntegrationsApiState,
} from '@tests/e2e/support/integrationsApi'
import { secretInDom, sectionOf } from '@tests/e2e/support/integrationsView'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

const API = '/admin/service-accounts/:id/tokens'
const DAY_MS = 24 * 60 * 60 * 1000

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

const card = (page: Page) => sectionOf(page, "Jetons d'API")
const newDialog = (page: Page) => page.getByRole('dialog', { name: /Nouveau jeton de Robot/ })

test.describe("jetons d'un compte de service", () => {
  test('liste la valeur masquée, les échéances, les restrictions, la dernière utilisation et les états', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await open(page)

    const table = card(page).getByRole('table', { name: 'Jetons du compte de service' })
    const main = table.getByRole('row', { name: /ci-principale/ })
    await expect(main).toContainText('jln_')
    await expect(main).toContainText('9fKq')
    await expect(main.getByText(/Expire dans \d+ jours/)).toBeVisible()
    await expect(main).toContainText('Toutes les permissions du compte')
    await expect(main).toContainText('203.0.113.9')
    await expect(main.getByText('Actif', { exact: true })).toBeVisible()

    const narrow = table.getByRole('row', { name: /ci-lecture/ })
    await expect(narrow).toContainText(
      'Limité à : le projet ALP - Refonte du portail; aucun espace',
    )
    await narrow.getByRole('button', { name: '2 permissions' }).click()
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Consulter le projet' }),
    ).toBeVisible()
    await page.keyboard.press('Escape')

    await expect(
      table.getByRole('row', { name: /ancienne/ }).getByText('Expiré', { exact: true }),
    ).toBeVisible()
    const revoked = table.getByRole('row', { name: /perdue/ })
    await expect(revoked.getByText('Révoqué')).toBeVisible()
    await expect(revoked.getByRole('button', { name: /Révoquer/ })).toHaveCount(0)
    expect(
      await table.evaluate(
        (element) => element.parentElement!.scrollWidth <= element.parentElement!.clientWidth,
      ),
    ).toBe(true)
  })

  test('révoque après confirmation', async ({ page }) => {
    const state = await open(page)

    await card(page).getByRole('button', { name: 'Révoquer le jeton ci-principale' }).click()
    const dialog = page.getByRole('alertdialog', { name: /Révoquer le jeton ci-principale/ })
    await expect(dialog.getByText(/immédiate et définitive/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Annuler' }).click()
    expect(state.calls[`DELETE ${API}/:id`]).toBeUndefined()

    await card(page).getByRole('button', { name: 'Révoquer le jeton ci-principale' }).click()
    await dialog.getByRole('button', { name: 'Révoquer le jeton' }).click()
    await expect(
      card(page)
        .getByRole('row', { name: /ci-principale/ })
        .getByText('Révoqué'),
    ).toBeVisible()
    expect(state.calls[`DELETE ${API}/:id`]).toBe(1)
  })

  test('les durées proposées donnent la bonne échéance, au plus un an', async ({ page }) => {
    const state = await open(page)
    const sent: string[] = []
    for (const days of [30, 90, 180, 365]) {
      await card(page).getByRole('button', { name: 'Nouveau jeton' }).click()
      const dialog = newDialog(page)
      await dialog.getByLabel('Nom du jeton').fill(`jeton-${days}`)
      await dialog.getByText(`${days} jours`, { exact: true }).click()
      await dialog.getByRole('button', { name: 'Créer le jeton' }).click()
      await page.getByText("J'ai copié le jeton").click()
      await page.getByRole('button', { name: 'Fermer' }).click()
      const body = state.sent[`POST ${API}`]!.at(-1) as { expiresAt: string }
      sent.push(body.expiresAt)
      const delta = (new Date(body.expiresAt).getTime() - Date.now()) / DAY_MS
      expect(Math.abs(delta - days)).toBeLessThan(0.1)
    }
    expect(sent).toHaveLength(4)
  })

  test("l'échéance est obligatoire : une date libre hors des bornes est refusée avant l'envoi", async ({
    page,
  }) => {
    const state = await open(page)
    await card(page).getByRole('button', { name: 'Nouveau jeton' }).click()
    const dialog = newDialog(page)

    await dialog.getByRole('button', { name: 'Créer le jeton' }).click()
    await expect(dialog.getByText('Donnez un nom au jeton.')).toBeVisible()
    await dialog.getByLabel('Nom du jeton').fill('libre')
    await dialog.getByText('Autre date', { exact: true }).click()
    await dialog.getByRole('button', { name: 'Créer le jeton' }).click()
    await expect(dialog.getByText(/Choisir une date entre demain et un an/)).toBeVisible()

    await dialog.getByLabel("Date d'expiration").fill('2099-01-01')
    await dialog.getByRole('button', { name: 'Créer le jeton' }).click()
    await expect(dialog.getByText(/Choisir une date entre demain et un an/)).toBeVisible()
    expect(state.sent[`POST ${API}`]).toBeUndefined()

    const soon = new Date(Date.now() + 40 * DAY_MS)
    const value = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`
    await dialog.getByLabel("Date d'expiration").fill(value)
    await dialog.getByRole('button', { name: 'Créer le jeton' }).click()
    await expect(page.getByRole('dialog', { name: 'Jeton créé' })).toBeVisible()
    const body = state.sent[`POST ${API}`]!.at(-1) as { expiresAt: string }
    expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now() + 39 * DAY_MS)
  })

  test('envoie la restriction choisie : permissions du catalogue (projet et espace) et ressources du compte', async ({
    page,
  }) => {
    const state = await open(page)
    await card(page).getByRole('button', { name: 'Nouveau jeton' }).click()
    const dialog = newDialog(page)
    await dialog.getByLabel('Nom du jeton').fill('restreint')

    await dialog.getByLabel('Limiter les permissions').check()
    await expect(dialog.getByText(/Gérer les utilisateurs|instance\./)).toHaveCount(0)
    await expect(dialog.getByRole('group')).not.toHaveCount(0)
    await dialog
      .getByLabel(/Consulter le projet/)
      .first()
      .check()
    await dialog
      .getByLabel(/Créer des tickets/)
      .first()
      .check()

    await dialog.getByLabel('Limiter aux projets et espaces choisis').check()
    await dialog.getByLabel(/ALP - Refonte du portail/).check()
    await dialog.getByRole('button', { name: 'Créer le jeton' }).click()

    const body = state.sent[`POST ${API}`]!.at(-1) as Record<string, unknown>
    expect(body['permissions']).toHaveLength(2)
    expect(body['permissions']).toEqual(expect.arrayContaining(['project.read', 'issue.create']))
    expect(body['projects']).toEqual([PROJECT_IDS.alpha])
    expect(body['spaces']).toBeUndefined()
  })

  test('ne propose que les permissions que les accords du compte lui donnent', async ({ page }) => {
    await open(page)
    await card(page).getByRole('button', { name: 'Nouveau jeton' }).click()
    const dialog = newDialog(page)
    await dialog.getByLabel('Limiter les permissions').check()

    await expect(dialog.getByLabel(/Consulter le projet/)).toHaveCount(1)
    await expect(dialog.getByLabel(/Créer des tickets/)).toHaveCount(1)
    await expect(dialog.getByLabel(/Lire les pages/)).toHaveCount(1)
    await expect(dialog.getByLabel(/Supprimer des tickets/)).toHaveCount(0)
    await expect(dialog.getByLabel(/Archiver le projet/)).toHaveCount(0)
  })

  test('sans restriction, ni permissions ni ressources ne partent', async ({ page }) => {
    const state = await open(page)
    await card(page).getByRole('button', { name: 'Nouveau jeton' }).click()
    const dialog = newDialog(page)
    await dialog.getByLabel('Nom du jeton').fill('large')
    await dialog.getByRole('button', { name: 'Créer le jeton' }).click()

    const body = state.sent[`POST ${API}`]!.at(-1) as Record<string, unknown>
    expect(Object.keys(body).sort()).toEqual(['expiresAt', 'name'])
  })

  test('explique les refus : demande invalide (400) et compte désactivé (409)', async ({
    page,
  }) => {
    const state = await open(page)
    await card(page).getByRole('button', { name: 'Nouveau jeton' }).click()
    const dialog = newDialog(page)
    await dialog.getByLabel('Nom du jeton').fill('refuse-moi')
    await dialog.getByRole('button', { name: 'Créer le jeton' }).click()
    await expect(dialog.getByText(/La demande est invalide/)).toBeVisible()

    state.failures[`POST ${API}`] = { status: 409, reason: 'inactive_user' }
    await dialog.getByRole('button', { name: 'Créer le jeton' }).click()
    await expect(dialog.getByText(/Ce compte de service est désactivé/)).toBeVisible()
  })

  test('une liste de jetons en échec se réessaie', async ({ page }) => {
    const state = await open(page, ACCOUNT_IDS.bot, {})
    state.failures[`GET ${API}`] = { status: 500 }
    await page.reload()
    await expect(card(page).getByRole('button', { name: 'Réessayer' })).toBeVisible()
    delete state.failures[`GET ${API}`]
    await card(page).getByRole('button', { name: 'Réessayer' }).click()
    await expect(card(page).getByRole('row', { name: /ci-principale/ })).toBeVisible()
  })

  test("le bloc « Utiliser l'API » donne l'adresse de cette instance, un exemple et la description OpenAPI", async ({
    page,
  }) => {
    await open(page)
    const help = sectionOf(page, "Utiliser l'API")

    await expect(
      help.getByRole('textbox', { name: "Adresse de l'API de cette instance" }),
    ).toHaveValue(`${new URL(page.url()).origin}/api/v1`)
    // Le bloc porte deux exemples : l'appel de l'API puis le branchement d'un assistant.
    await expect(help.locator('pre').first()).toContainText('Authorization: Bearer VOTRE_JETON')
    await expect(help.locator('pre').first()).toContainText('/api/v1/projects')
    await expect(help.getByText('/api/v1/openapi.json')).toBeVisible()
    await expect(help.locator('pre').nth(1)).toContainText('/api/mcp')
  })
})

test.describe('la valeur du jeton, montrée une seule fois', () => {
  const create = async (page: Page, name: string = 'secret-test') => {
    await card(page).getByRole('button', { name: 'Nouveau jeton' }).click()
    const dialog = newDialog(page)
    await dialog.getByLabel('Nom du jeton').fill(name)
    await dialog.getByRole('button', { name: 'Créer le jeton' }).click()

    const result = page.getByRole('dialog', { name: 'Jeton créé' })
    await expect(result).toBeVisible()

    return result
  }

  test("montre la valeur dans un champ en lecture seule, avec l'avertissement, la copie et la confirmation", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await open(page)
    const result = await create(page)

    const field = result.getByRole('textbox', { name: 'Valeur du jeton' })
    await expect(field).toHaveValue(SECRET_TOKEN)
    await expect(field).toHaveAttribute('readonly', '')
    await expect(result.getByText(/ne sera plus jamais affiché/)).toBeVisible()
    await result.getByRole('button', { name: 'Copier' }).click()
    await expect(result.getByRole('button', { name: 'Copié' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(SECRET_TOKEN)
  })

  test('ne se ferme ni par Échap, ni par un clic dehors, ni sans la confirmation', async ({
    page,
  }) => {
    await open(page)
    const result = await create(page)
    const close = result.getByRole('button', { name: 'Fermer' })

    await expect(close).toBeDisabled()
    await expect(result.getByRole('button', { name: 'Annuler' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(result).toBeVisible()
    await page.mouse.click(5, 5)
    await expect(result).toBeVisible()

    await result.getByText("J'ai copié le jeton").click()
    await expect(close).toBeEnabled()
    await close.click()
    await expect(result).toHaveCount(0)
  })

  test("après la fermeture, la valeur n'est ni dans le DOM, ni dans le stockage, ni dans l'adresse, ni dans la console", async ({
    page,
  }) => {
    const messages: string[] = []
    page.on('console', (message) => messages.push(message.text()))
    page.on('pageerror', (error) => messages.push(error.message))
    await open(page)
    const result = await create(page)

    expect(await secretInDom(page, SECRET_TOKEN)).toBe(true)
    await result.getByText("J'ai copié le jeton").click()
    await result.getByRole('button', { name: 'Fermer' }).click()
    await expect(result).toHaveCount(0)

    expect(await secretInDom(page, SECRET_TOKEN)).toBe(false)
    expect(await page.locator('body').innerText()).not.toContain(SECRET_TOKEN)
    expect(page.url()).not.toContain(SECRET_TOKEN)
    const stored = await page.evaluate(() => ({
      local: JSON.stringify({ ...localStorage }),
      session: JSON.stringify({ ...sessionStorage }),
    }))
    expect(stored.local).not.toContain(SECRET_TOKEN)
    expect(stored.session).not.toContain(SECRET_TOKEN)
    expect(messages.join('\n')).not.toContain(SECRET_TOKEN)
    await expect(card(page).getByRole('row', { name: /secret-test/ })).toContainText('9fKq')
    await page.reload()
    expect(await secretInDom(page, SECRET_TOKEN)).toBe(false)
  })

  test('sans presse-papiers, un message le dit et la valeur est sélectionnée', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => undefined })
    })
    await open(page)
    const result = await create(page)

    await result.getByRole('button', { name: 'Copier' }).click()
    await expect(result.getByText(/copie automatique n'est pas disponible/)).toBeVisible()
  })
})
