import { type Page } from '@playwright/test'

import {
  installIntegrationsApi,
  SECRET_WEBHOOK,
  WEBHOOK_IDS,
  type IntegrationsApiState,
} from '@tests/e2e/support/integrationsApi'
import { webhook } from '@tests/e2e/support/integrationsData'
import { secretInDom, sectionOf } from '@tests/e2e/support/integrationsView'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { ALL_PROJECT_KEYS, project } from '@tests/e2e/support/projectsData'
import { expect, test } from '@tests/e2e/support/test'

const PATH = `/projets/${PROJECT_IDS.alpha}/parametres/webhooks`
const API = '/projects/:id/webhooks'

const open = async (
  page: Page,
  options: { keys?: string[]; instance?: string[]; over?: Partial<IntegrationsApiState> } = {},
) => {
  const keys = options.keys ?? [...ALL_PROJECT_KEYS, 'project.webhooks.manage']
  const instance = options.instance ?? ['instance.projects.create']
  await installProjectsApi(page, {
    instancePermissions: instance,
    projects: [project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', { permissions: keys })],
  })
  const state = await installIntegrationsApi(page, {
    instancePermissions: instance,
    ...options.over,
  })
  await page.goto(PATH)

  return state
}

const card = (page: Page) => sectionOf(page, 'Webhooks')
const row = (page: Page, name: string) => card(page).getByRole('row', { name: new RegExp(name) })

test.describe('webhooks du projet', () => {
  test("l'entrée « Webhooks » des paramètres et la page exigent project.webhooks.manage", async ({
    page,
  }) => {
    await open(page, { keys: ALL_PROJECT_KEYS })

    await expect(page).not.toHaveURL(/webhooks/)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres/general`)
    await expect(page.getByRole('link', { name: 'Webhooks' })).toHaveCount(0)
  })

  test('avec la permission, la sous-navigation propose « Webhooks »', async ({ page }) => {
    await open(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/parametres/general`)

    await page
      .getByRole('navigation', { name: 'Sections des paramètres' })
      .getByRole('link', { name: 'Webhooks' })
      .click()

    await expect(page).toHaveURL(/parametres\/webhooks$/)
    await expect(card(page).getByRole('table', { name: 'Webhooks du projet' })).toBeVisible()
  })

  test("liste le nom, l'adresse avec son hôte en valeur, les événements et l'état", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await open(page)

    const live = row(page, 'Pont de discussion')
    await expect(live).toContainText('https://hooks.example.com/jalon/alpha')
    await expect(live.locator('[class*="urlHost"]')).toHaveText('hooks.example.com')
    await expect(live.getByText('Ticket créé')).toBeVisible()
    await expect(live.getByText('+ 2')).toBeVisible()
    await expect(live.getByText('Actif', { exact: true })).toBeVisible()

    const auto = row(page, 'Tableau de bord')
    await expect(auto.getByText('Désactivé automatiquement')).toBeVisible()
    await expect(auto.getByText('Désactivé après des échecs répétés')).toBeVisible()
    await expect(auto.getByText(/depuis le 10\/11\/2026/)).toBeVisible()

    const hand = row(page, 'Essai manuel')
    await expect(hand.getByText('Désactivé', { exact: true })).toBeVisible()
    await expect(hand.getByText('Désactivé automatiquement')).toHaveCount(0)
    expect(
      await card(page)
        .getByRole('table')
        .evaluate(
          (element) => element.parentElement!.scrollWidth <= element.parentElement!.clientWidth,
        ),
    ).toBe(true)
  })

  test('« Destination retirée » se lit en clair', async ({ page }) => {
    await open(page, {
      over: {
        webhooks: {
          [PROJECT_IDS.alpha]: [
            webhook(WEBHOOK_IDS.live, 'Retiré', 'https://gone.example.com/x', {
              enabled: false,
              disabledReason: 'destination_removed',
              disabledAt: '2026-11-12T08:00:00.000Z',
            }),
          ],
        },
      },
    })

    await expect(page.getByText('Destination retirée de la liste autorisée')).toBeVisible()
  })

  test('les actions du menu : modifier, activer ou désactiver, test, secret, livraisons, supprimer', async ({
    page,
  }) => {
    await open(page)

    await card(page).getByRole('button', { name: 'Actions du webhook Pont de discussion' }).click()
    for (const label of [
      'Modifier',
      'Désactiver',
      'Envoyer un test',
      'Changer le secret',
      'Livraisons',
      'Supprimer',
    ]) {
      await expect(page.getByRole('menuitem', { name: label, exact: true })).toBeVisible()
    }
    await page.keyboard.press('Escape')
    await card(page).getByRole('button', { name: 'Actions du webhook Essai manuel' }).click()
    await expect(page.getByRole('menuitem', { name: 'Activer', exact: true })).toBeVisible()
  })

  test("active et désactive : l'activation efface le motif", async ({ page }) => {
    const state = await open(page)

    await card(page).getByRole('button', { name: 'Actions du webhook Tableau de bord' }).click()
    await page.getByRole('menuitem', { name: 'Activer', exact: true }).click()
    await expect(row(page, 'Tableau de bord').getByText('Actif', { exact: true })).toBeVisible()
    expect(state.sent[`PATCH ${API}/:id`]?.at(-1)).toEqual({ enabled: true })
    await expect(page.getByText('Désactivé après des échecs répétés')).toHaveCount(0)

    await card(page).getByRole('button', { name: 'Actions du webhook Tableau de bord' }).click()
    await page.getByRole('menuitem', { name: 'Désactiver', exact: true }).click()
    await expect(row(page, 'Tableau de bord').getByText('Désactivé', { exact: true })).toBeVisible()
    expect(state.sent[`PATCH ${API}/:id`]?.at(-1)).toEqual({ enabled: false })
  })

  test('supprime après confirmation ; annuler ne change rien', async ({ page }) => {
    const state = await open(page)
    await card(page).getByRole('button', { name: 'Actions du webhook Essai manuel' }).click()
    await page.getByRole('menuitem', { name: 'Supprimer', exact: true }).click()
    const dialog = page.getByRole('alertdialog', { name: /Supprimer Essai manuel/ })
    await expect(dialog.getByText(/historique de ses livraisons disparaissent/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Annuler' }).click()
    expect(state.calls[`DELETE ${API}/:id`]).toBeUndefined()

    await card(page).getByRole('button', { name: 'Actions du webhook Essai manuel' }).click()
    await page.getByRole('menuitem', { name: 'Supprimer', exact: true }).click()
    await dialog.getByRole('button', { name: 'Supprimer' }).click()
    await expect(row(page, 'Essai manuel')).toHaveCount(0)
  })

  test("l'état vide propose d'en créer un, une panne se réessaie, un 404 se dit", async ({
    page,
  }) => {
    const state = await open(page, { over: { webhooks: { [PROJECT_IDS.alpha]: [] } } })
    await expect(card(page).getByText('Aucun webhook', { exact: true })).toBeVisible()

    state.failures[`GET ${API}`] = { status: 500 }
    await page.reload()
    await expect(card(page).getByText(/L'action a échoué/)).toBeVisible()
    state.failures[`GET ${API}`] = { status: 404 }
    await page.reload()
    await expect(card(page).getByText(/n'existe plus/)).toBeVisible()
  })

  test("atteindre vingt webhooks désactive le bouton et l'explique", async ({ page }) => {
    const many = Array.from({ length: 20 }, (_item, index) =>
      webhook(
        `80000000-0000-4000-8000-0000000001${String(index).padStart(2, '0')}`,
        `Hook ${index + 1}`,
        'https://hooks.example.com/x',
      ),
    )
    await open(page, { over: { webhooks: { [PROJECT_IDS.alpha]: many } } })

    await expect(card(page).getByRole('button', { name: 'Nouveau webhook' })).toBeDisabled()
    await expect(
      card(page)
        .getByText(/nombre maximal de webhooks \(20\)/)
        .first(),
    ).toBeVisible()
  })
})

test.describe('création et modification', () => {
  const fill = async (page: Page, url: string = 'https://hooks.example.com/nouveau') => {
    await card(page).getByRole('button', { name: 'Nouveau webhook' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau webhook' })
    await dialog.getByLabel('Nom', { exact: true }).fill('Alerte astreinte')
    await dialog.getByLabel('Adresse de destination').fill(url)

    return dialog
  }

  test('regroupe les événements en tickets, versions et pages, avec « Tout sélectionner » par groupe', async ({
    page,
  }) => {
    await open(page)
    await card(page).getByRole('button', { name: 'Nouveau webhook' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau webhook' })

    for (const group of ['Tickets', 'Versions', 'Pages']) {
      await expect(dialog.getByRole('group', { name: new RegExp(group) })).toBeVisible()
    }
    await expect(dialog.getByText("Les champs d'un ticket changent, hors statut.")).toBeVisible()
    const tickets = dialog.getByRole('group', { name: /Tickets/ })
    await tickets.getByRole('button', { name: 'Tout sélectionner' }).click()
    await expect(tickets.getByRole('checkbox', { checked: true })).toHaveCount(5)
    await tickets.getByRole('button', { name: 'Tout désélectionner' }).click()
    await expect(tickets.getByRole('checkbox', { checked: true })).toHaveCount(0)
  })

  test("valide avant l'envoi : nom, adresse puis événements", async ({ page }) => {
    const state = await open(page)
    await card(page).getByRole('button', { name: 'Nouveau webhook' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau webhook' })

    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(dialog.getByText('Donnez un nom au webhook.')).toBeVisible()
    await dialog.getByLabel('Nom', { exact: true }).fill('X')
    await dialog.getByLabel('Adresse de destination').fill('pas une adresse')
    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(dialog.getByText('Saisissez une adresse http ou https valide.')).toBeVisible()
    await dialog.getByLabel('Adresse de destination').fill('https://hooks.example.com/x')
    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(dialog.getByText('Choisissez au moins un événement.')).toBeVisible()
    expect(state.sent[`POST ${API}`]).toBeUndefined()
  })

  test("crée un webhook : le secret n'apparaît que dans l'étape de résultat", async ({ page }) => {
    const state = await open(page)
    const dialog = await fill(page)
    await dialog
      .getByRole('group', { name: /Pages/ })
      .getByRole('button', { name: 'Tout sélectionner' })
      .click()
    await dialog.getByRole('button', { name: 'Créer' }).click()

    const result = page.getByRole('dialog', { name: 'Secret de signature' })
    await expect(result.getByRole('textbox', { name: 'Secret de signature' })).toHaveValue(
      SECRET_WEBHOOK,
    )
    await expect(result.getByText(/ne sera plus jamais affiché/)).toBeVisible()
    await expect(
      result.getByText(/En-têtes : Jalon-Signature, Jalon-Timestamp, Jalon-Delivery, Jalon-Event/),
    ).toBeVisible()
    await expect(
      result.getByText(/HMAC-SHA-256 hexadécimal de la chaîne horodatage\.corps/),
    ).toBeVisible()
    expect(state.sent[`POST ${API}`]?.at(-1)).toEqual({
      name: 'Alerte astreinte',
      url: 'https://hooks.example.com/nouveau',
      events: ['page.created', 'page.updated', 'page.archived'],
      enabled: true,
    })
    await expect(row(page, 'Alerte astreinte')).toBeVisible()
  })

  test("le secret ne se ferme qu'après confirmation puis n'est nulle part : DOM, stockage, adresse, console", async ({
    page,
  }) => {
    const messages: string[] = []
    page.on('console', (message) => messages.push(message.text()))
    await open(page)
    const dialog = await fill(page)
    await dialog
      .getByRole('group', { name: /Versions/ })
      .getByRole('button', { name: 'Tout sélectionner' })
      .click()
    await dialog.getByRole('button', { name: 'Créer' }).click()

    const result = page.getByRole('dialog', { name: 'Secret de signature' })
    await expect(result).toBeVisible()
    expect(await secretInDom(page, SECRET_WEBHOOK)).toBe(true)
    const close = result.getByRole('button', { name: 'Fermer' })
    await expect(close).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(result).toBeVisible()
    await result.getByText("J'ai copié le secret").click()
    await close.click()
    await expect(result).toHaveCount(0)

    expect(await secretInDom(page, SECRET_WEBHOOK)).toBe(false)
    expect(page.url()).not.toContain(SECRET_WEBHOOK)
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
    expect(stored).not.toContain(SECRET_WEBHOOK)
    expect(messages.join('\n')).not.toContain(SECRET_WEBHOOK)
  })

  test("« host_not_allowed » explique qu'un administrateur d'instance doit ajouter l'hôte, avec le lien pour qui le peut", async ({
    page,
  }) => {
    await open(page, { instance: ['instance.integrations.manage'] })
    const dialog = await fill(page, 'https://autre.invalid/x')
    await dialog
      .getByRole('group', { name: /Versions/ })
      .getByRole('button', { name: 'Tout sélectionner' })
      .click()
    await dialog.getByRole('button', { name: 'Créer' }).click()

    await expect(
      dialog.getByText(/n'est pas dans la liste des destinations autorisées/),
    ).toBeVisible()
    await expect(
      dialog.getByText(/administrateur de l'instance doit d'abord ajouter cet hôte/),
    ).toBeVisible()
    await expect(
      dialog.getByRole('link', { name: 'Ouvrir les destinations des webhooks' }),
    ).toHaveAttribute('href', '/administration/integrations')
  })

  test("sans le droit d'administrer les intégrations, le lien est absent", async ({ page }) => {
    await open(page)
    const dialog = await fill(page, 'https://autre.invalid/x')
    await dialog
      .getByRole('group', { name: /Versions/ })
      .getByRole('button', { name: 'Tout sélectionner' })
      .click()
    await dialog.getByRole('button', { name: 'Créer' }).click()

    await expect(
      dialog.getByText(/administrateur de l'instance doit d'abord ajouter cet hôte/),
    ).toBeVisible()
    await expect(
      dialog.getByRole('link', { name: 'Ouvrir les destinations des webhooks' }),
    ).toHaveCount(0)
  })

  const refusals: [string, string, RegExp][] = [
    ['http', 'http://hooks.example.com/x', /doit commencer par https/],
    [
      'adresse invalide',
      'https://user:secret@hooks.example.com/x',
      /doit être une adresse http ou https, sans identifiants/,
    ],
    ['réseau interne', 'https://10.0.0.5/x', /réseau interne, que l'instance refuse/],
  ]
  for (const [name, url, message] of refusals) {
    test(`explique le refus « ${name} » près du champ de l'adresse`, async ({ page }) => {
      await open(page)
      const dialog = await fill(page, url)
      await dialog
        .getByRole('group', { name: /Versions/ })
        .getByRole('button', { name: 'Tout sélectionner' })
        .click()
      await dialog.getByRole('button', { name: 'Créer' }).click()

      await expect(dialog.getByText(message)).toBeVisible()
    })
  }

  test('la limite de vingt webhooks (409) et un 403 sont expliqués', async ({ page }) => {
    const state = await open(page)
    state.failures[`POST ${API}`] = { status: 409, reason: 'webhook_limit' }
    const dialog = await fill(page)
    await dialog
      .getByRole('group', { name: /Versions/ })
      .getByRole('button', { name: 'Tout sélectionner' })
      .click()
    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(dialog.getByText(/nombre maximal de webhooks \(20\)/)).toBeVisible()

    state.failures[`POST ${API}`] = { status: 403 }
    await dialog.getByRole('button', { name: 'Créer' }).click()
    await expect(dialog.getByText(/pas ou plus le droit/)).toBeVisible()
  })

  test("modifie : seuls les champs changés partent, sans l'option « activé »", async ({ page }) => {
    const state = await open(page)
    await card(page).getByRole('button', { name: 'Actions du webhook Pont de discussion' }).click()
    await page.getByRole('menuitem', { name: 'Modifier', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Modifier le webhook' })
    await expect(dialog.getByLabel('Activé')).toHaveCount(0)
    await expect(dialog.getByLabel('Nom', { exact: true })).toHaveValue('Pont de discussion')

    await dialog.getByLabel('Nom', { exact: true }).fill('Pont renommé')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(row(page, 'Pont renommé')).toBeVisible()
    const body = state.sent[`PATCH ${API}/:id`]?.at(-1) as Record<string, unknown>
    expect(body['name']).toBe('Pont renommé')
    expect(body['url']).toBeUndefined()
  })

  test('change le secret après confirmation : le nouveau est montré une fois', async ({ page }) => {
    const state = await open(page)
    await card(page).getByRole('button', { name: 'Actions du webhook Pont de discussion' }).click()
    await page.getByRole('menuitem', { name: 'Changer le secret', exact: true }).click()
    const confirm = page.getByRole('alertdialog', {
      name: /Changer le secret de Pont de discussion/,
    })
    await expect(confirm.getByText(/L'ancien cesse de valoir/)).toBeVisible()
    await confirm.getByRole('button', { name: 'Changer le secret' }).click()

    const result = page.getByRole('dialog', { name: 'Secret de signature' })
    await expect(result.getByRole('textbox', { name: 'Secret de signature' })).toHaveValue(
      SECRET_WEBHOOK,
    )
    expect(state.calls[`POST ${API}/:id/rotate-secret`]).toBe(1)
    await result.getByText("J'ai copié le secret").click()
    await result.getByRole('button', { name: 'Fermer' }).click()
    expect(await secretInDom(page, SECRET_WEBHOOK)).toBe(false)
  })
})
