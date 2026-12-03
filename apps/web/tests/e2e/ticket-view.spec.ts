/* eslint-disable @typescript-eslint/no-explicit-any */

import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { project } from '@tests/e2e/support/projectsData'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens, installTicketsApi } from '@tests/e2e/support/ticketsApi'
import { PEOPLE, STATUS_IDS } from '@tests/e2e/support/ticketsData'

const BASE = `/projets/${PROJECT_IDS.alpha}/tickets`
const API = `/projects/${PROJECT_IDS.alpha}/issues`

test.describe('fiche du ticket : en-tête et champs', () => {
  test('modifie le titre sur place au clavier et envoie la version', async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/2`)

    await page.getByRole('button', { name: 'Modifier le titre : Page de connexion' }).click()
    const input = page.getByRole('textbox', { name: 'Titre du ticket' })
    await expect(input).toBeFocused()
    await input.fill('Page de connexion unifiée')
    await input.press('Enter')

    await expect(
      page.getByRole('heading', { level: 1, name: 'Page de connexion unifiée' }),
    ).toBeVisible()
    await expect(
      page.getByRole('status').filter({ hasText: 'Modification enregistrée.' }),
    ).toHaveCount(1)
    expect(state.sent[`PATCH ${API}/2`]?.at(-1)).toEqual({
      title: 'Page de connexion unifiée',
      version: 1,
    })
    await expect(page.getByRole('button', { name: /Modifier le titre/ })).toBeFocused()
  })

  test('Échap abandonne la modification du titre', async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/2`)

    await page.getByRole('button', { name: /Modifier le titre/ }).click()
    await page.getByRole('textbox', { name: 'Titre du ticket' }).fill('Autre chose')
    await page.keyboard.press('Escape')

    await expect(page.getByRole('heading', { level: 1, name: 'Page de connexion' })).toBeVisible()
    expect(state.sent[`PATCH ${API}/2`]).toBeUndefined()
  })

  test('change le statut par une transition', async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/2`)

    await expect(
      page.getByRole('group', { name: 'Changer le statut' }).getByRole('button'),
    ).toHaveCount(2)
    await page.getByRole('button', { name: 'Terminer' }).click()

    await expect(page.locator('dd').filter({ hasText: 'Terminé' })).toBeVisible()
    expect(state.sent[`POST ${API}/2/transitions`]?.at(-1)).toEqual({
      transitionId: STATUS_IDS.done,
      version: 1,
    })
    await expect(page.getByRole('button', { name: 'Terminer' })).toHaveCount(0)
  })

  test('refus stale : bandeau, ticket actualisé, saisie conservée puis réappliquée', async ({
    page,
  }) => {
    const state = await installTicketScreens(page, undefined, { staleNext: true })
    await page.goto(`${BASE}/2`)

    await page.getByRole('button', { name: /Modifier le titre/ }).click()
    const input = page.getByRole('textbox', { name: 'Titre du ticket' })
    await input.fill('Mon titre à moi')
    await input.press('Enter')

    const banner = page.getByText('Ce ticket a été modifié entre-temps.').first()
    await expect(banner).toBeVisible()
    await expect(page.getByText("Votre saisie n'a pas été perdue")).toBeVisible()
    await expect(input).toHaveValue('Mon titre à moi')
    await expect(page.getByText('Titre changé ailleurs')).toHaveCount(0)

    await input.press('Enter')
    await expect(page.getByRole('heading', { level: 1, name: 'Mon titre à moi' })).toBeVisible()
    await expect(page.getByText("Votre saisie n'a pas été perdue")).toHaveCount(0)
    const sent = state.sent[`PATCH ${API}/2`]!
    expect(sent.at(0)).toMatchObject({ version: 1 })
    expect(sent.at(-1)).toEqual({ title: 'Mon titre à moi', version: 2 })
  })

  test('modifie le responsable, les étiquettes et un champ personnalisé sur place', async ({
    page,
  }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/3`)

    await page.getByRole('button', { name: 'Modifier : Responsable' }).click()
    await page.getByLabel('Responsable', { exact: true }).selectOption({ label: 'Sam Durand' })
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.locator('dd').filter({ hasText: 'Sam Durand' })).toBeVisible()
    expect(state.sent[`PATCH ${API}/3`]?.at(-1)).toEqual({ assigneeId: PEOPLE.sam.id, version: 1 })

    await page.getByRole('button', { name: 'Modifier : Étiquettes' }).click()
    await page.getByLabel('Étiquettes').fill('docs')
    await page.getByLabel('Étiquettes').press('Enter')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.locator('dd').filter({ hasText: 'docs' })).toBeVisible()

    await page.getByRole('button', { name: 'Modifier : Estimation' }).click()
    await page.getByLabel('Estimation').fill('8')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.locator('dd').filter({ hasText: /^8/ })).toBeVisible()
    expect(state.sent[`PATCH ${API}/3`]?.at(-1)).toMatchObject({ custom: { estimation: 8 } })
  })

  test("modifie la description avec l'éditeur", async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/2`)

    await expect(page.getByText('Reprendre le formulaire de connexion.')).toBeVisible()
    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    const editor = page.getByRole('textbox', { name: 'Description' })
    await editor.click()
    await page.keyboard.press('Control+End')
    await page.keyboard.type(' Et la page de récupération.')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('Et la page de récupération.')).toBeVisible()
    const sent = state.sent[`PATCH ${API}/2`]!.at(-1) as Record<string, any>
    expect(sent['description'].content[0].content[0].text).toBe(
      'Reprendre le formulaire de connexion. Et la page de récupération.',
    )
  })

  test('suit puis ne suit plus un ticket', async ({ page }) => {
    await installTicketScreens(page)
    await page.goto(`${BASE}/2`)

    await page.getByRole('button', { name: 'Suivre (0)' }).click()
    await expect(page.getByRole('button', { name: 'Ne plus suivre (1)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.getByRole('button', { name: 'Ne plus suivre (1)' }).click()
    await expect(page.getByRole('button', { name: 'Suivre (0)' })).toBeVisible()
  })

  test('défait le suivi et dit le refus quand le serveur refuse', async ({ page }) => {
    await installTicketScreens(page)
    await page.route(`**/api${API}/2/watchers`, (route) =>
      route.fulfill({ status: 403, contentType: 'application/json', body: '{"statusCode":403}' }),
    )
    await page.goto(`${BASE}/2`)

    await page.getByRole('button', { name: 'Suivre (0)' }).click()
    await expect(page.getByRole('alert')).toContainText("Vous n'avez pas le droit")
    await expect(page.getByRole('button', { name: 'Suivre (0)' })).toBeVisible()
  })

  test('supprime le ticket après confirmation', async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/2`)

    await page.getByRole('button', { name: 'Actions sur le ticket' }).click()
    await page.getByRole('menuitem', { name: 'Supprimer le ticket' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Supprimer ALP-2 ?' })
    await dialog.getByRole('button', { name: 'Supprimer' }).click()

    await expect(page).toHaveURL(new RegExp(`${BASE}$`))
    expect(state.issues.map((issue) => issue.number)).not.toContain(2)
  })
})

test.describe('fiche du ticket : introuvable et lecture seule', () => {
  test('ticket inconnu et lien court : la même page neutre', async ({ page }) => {
    await installTicketScreens(page)

    await page.goto(`${BASE}/999`)
    await expect(page.getByRole('heading', { name: 'Ticket introuvable' })).toBeVisible()
    await page.goto('/t/ALP-999')
    await expect(page.getByRole('heading', { name: 'Ticket introuvable' })).toBeVisible()
    await page.goto('/t/pas-une-cle')
    await expect(page.getByRole('heading', { name: 'Ticket introuvable' })).toBeVisible()
  })

  test('un ticket que la personne ne peut pas lire donne la même page', async ({ page }) => {
    await installTicketScreens(page, undefined, { hiddenKeys: ['ALP-3'] })

    await page.goto('/t/ALP-3')
    await expect(page.getByRole('heading', { name: 'Ticket introuvable' })).toBeVisible()
  })

  test('le lien court mène au ticket', async ({ page }) => {
    await installTicketScreens(page)

    await page.goto('/t/ALP-2')
    await expect(page).toHaveURL(new RegExp(`${BASE}/2$`))
    await expect(page.getByRole('heading', { level: 1, name: 'Page de connexion' })).toBeVisible()
  })

  test('un lecteur ne voit aucun contrôle de modification', async ({ page }) => {
    await installProjectsApi(page, {
      projects: [
        project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', { permissions: ['project.read'] }),
      ],
    })
    await installTicketsApi(page)
    await page.route(`**/api${API}/2/transitions`, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"transitions":[]}' }),
    )
    await page.goto(`${BASE}/2`)

    await expect(page.getByRole('heading', { level: 1, name: 'Page de connexion' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Modifier/ })).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'Changer le statut' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Actions sur le ticket' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Commenter' })).toHaveCount(0)
    await page.getByRole('tab', { name: /Pièces jointes/ }).click()
    await expect(page.getByRole('button', { name: 'Ajouter un fichier' })).toHaveCount(0)
    await page.getByRole('tab', { name: /Liens/ }).click()
    await expect(page.getByRole('button', { name: 'Lier', exact: true })).toHaveCount(0)
  })

  test("refus 403 d'une modification : message clair, rien ne change", async ({ page }) => {
    await installTicketScreens(page)
    await page.route(`**/api${API}/2`, (route) =>
      route.request().method() === 'PATCH'
        ? route.fulfill({
            status: 403,
            contentType: 'application/json',
            body: '{"statusCode":403}',
          })
        : route.fallback(),
    )
    await page.goto(`${BASE}/2`)

    await page.getByRole('button', { name: /Modifier le titre/ }).click()
    await page.getByRole('textbox', { name: 'Titre du ticket' }).fill('Interdit')
    await page.keyboard.press('Enter')

    await expect(page.getByRole('alert')).toContainText("Vous n'avez pas le droit de faire cela")
  })
})
