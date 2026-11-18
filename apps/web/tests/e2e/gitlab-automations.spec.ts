import { type Page } from '@playwright/test'

import { GITLAB_IDS, installGitlabApi, type GitlabApiState } from '@tests/e2e/support/gitlabApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { IDS, installSettingsApi, MANAGER_KEYS } from '@tests/e2e/support/settingsApi'
import { expect, test } from '@tests/e2e/support/test'

const PATH = `/projets/${PROJECT_IDS.alpha}/parametres/gitlab`
const API = '/projects/:id/gitlab'

const open = async (
  page: Page,
  over: Partial<GitlabApiState> = {},
  permissions: string[] = MANAGER_KEYS,
): Promise<GitlabApiState> => {
  await installSettingsApi(page, { permissions })
  const state = await installGitlabApi(page, over)
  await page.goto(PATH)

  return state
}

const rules = (page: Page) => page.getByRole('table', { name: "Règles d'automatisation" })

test.describe('paramètres GitLab : automatisations', () => {
  test('lit chaque règle en une phrase, avec la catégorie du statut visé', async ({ page }) => {
    await open(page)

    const merged = rules(page).getByRole('row', { name: /fusionnée/ })
    await expect(merged).toContainText(
      'Quand une merge request est fusionnée vers main sur equipe/portail, passer le ticket à Terminé.',
    )
    await expect(merged.getByText('Terminé', { exact: true }).last()).toBeVisible()
    const opened = rules(page).getByRole('row', { name: /ouverte/ })
    await expect(opened).toContainText(
      'Quand une merge request est ouverte sur equipe/portail, passer le ticket à Relecture.',
    )
    await expect(opened).toContainText("S'applique aussi aux tickets déjà terminés.")
    await expect(page.getByText(/transition vers ce statut depuis son statut actuel/)).toBeVisible()
  })

  test('les trois tableaux tiennent à 1280 px sans défiler', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await open(page)

    for (const name of [
      "Règles d'automatisation",
      'Événements GitLab en échec',
      'Dépôts GitLab liés au projet',
    ]) {
      const table = page.getByRole('table', { name })
      await expect(table).toBeVisible()
      expect(
        await table.evaluate(
          (element) => element.parentElement!.scrollWidth <= element.parentElement!.clientWidth,
        ),
        name,
      ).toBe(true)
    }
  })

  test('crée une règle avec un motif de branche et un statut', async ({ page }) => {
    const state = await open(page)

    await page.getByRole('button', { name: 'Ajouter une règle' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une règle' })
    await dialog.getByLabel('Dépôt').selectOption({ label: 'equipe/portail' })
    await dialog.getByLabel('Quand').selectOption('merge_request_closed')
    await expect(
      dialog.getByText(/\* pour une suite de caractères et \? pour un seul/),
    ).toBeVisible()
    await dialog.getByLabel('Branche cible').fill('release/*')
    await dialog.getByLabel('Passer le ticket à').selectOption({ label: 'À faire' })
    await expect(dialog.getByText('Catégorie du statut :')).toBeVisible()
    await dialog.getByRole('checkbox', { name: /Aussi depuis un statut terminé/ }).check()
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(dialog).toHaveCount(0)
    await expect(rules(page).getByRole('row', { name: /fermée/ })).toContainText('release/*')
    expect(state.sent[`POST ${API}/automations`]?.at(-1)).toEqual({
      linkId: GITLAB_IDS.linkApp,
      trigger: 'merge_request_closed',
      targetBranchPattern: 'release/*',
      targetStatusId: IDS.todo,
      fromDone: true,
      enabled: true,
    })
  })

  test('valide le dépôt, le statut et le motif avant tout envoi', async ({ page }) => {
    const state = await open(page)

    await page.getByRole('button', { name: 'Ajouter une règle' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une règle' })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText('Choisissez un dépôt.')).toBeVisible()
    await dialog.getByLabel('Dépôt').selectOption({ index: 1 })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText('Choisissez le statut visé.')).toBeVisible()
    await dialog.getByLabel('Passer le ticket à').selectOption({ index: 1 })
    await dialog.getByLabel('Branche cible').fill('release 1')
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect(dialog.getByText(/Utilisez des lettres, des chiffres/)).toBeVisible()
    expect(state.sent[`POST ${API}/automations`]).toBeUndefined()
  })

  test('explique un refus « automation_invalid »', async ({ page }) => {
    await open(page, {
      failures: { [`POST ${API}/automations`]: { status: 409, reason: 'automation_invalid' } },
    })

    await page.getByRole('button', { name: 'Ajouter une règle' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ajouter une règle' })
    await dialog.getByLabel('Dépôt').selectOption({ index: 1 })
    await dialog.getByLabel('Passer le ticket à').selectOption({ index: 1 })
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click()

    await expect(dialog.getByText(/Cette règle n'est pas valide/)).toBeVisible()
  })

  test('modifie une règle : seul ce qui change est envoyé, le dépôt reste fixe', async ({
    page,
  }) => {
    const state = await open(page)

    await page
      .getByRole('button', { name: /Modifier la règle/ })
      .first()
      .click()
    const dialog = page.getByRole('dialog', { name: 'Modifier la règle' })
    await expect(dialog.getByLabel('Dépôt')).toBeDisabled()
    await dialog.getByLabel('Branche cible').fill('release/*')
    await dialog.getByLabel('Passer le ticket à').selectOption({ label: 'En cours' })
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(dialog).toHaveCount(0)
    await expect(rules(page).getByRole('row', { name: /release\/\*/ })).toContainText('En cours')
    expect(state.sent[`PATCH ${API}/automations/:id`]?.at(-1)).toEqual({
      targetBranchPattern: 'release/*',
      targetStatusId: IDS.doing,
    })
  })

  test('active et désactive une règle sur place', async ({ page }) => {
    const state = await open(page)

    const opened = rules(page).getByRole('row', { name: /ouverte/ })
    await opened.getByRole('switch', { name: 'Active' }).click()
    await expect(opened.getByRole('switch', { name: 'Active' })).toBeChecked()
    expect(state.sent[`PATCH ${API}/automations/:id`]?.at(-1)).toEqual({ enabled: true })

    await opened.getByRole('switch', { name: 'Active' }).click()
    await expect(opened.getByRole('switch', { name: 'Active' })).not.toBeChecked()
  })

  test('supprime une règle après confirmation', async ({ page }) => {
    await open(page)

    await page
      .getByRole('button', { name: /Supprimer la règle/ })
      .first()
      .click()
    const dialog = page.getByRole('alertdialog', { name: 'Supprimer cette règle ?' })
    await expect(dialog.getByText(/fusionnée vers/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Annuler' }).click()
    await expect(rules(page).getByRole('row', { name: /fusionnée/ })).toBeVisible()

    await page
      .getByRole('button', { name: /Supprimer la règle/ })
      .first()
      .click()
    await dialog.getByRole('button', { name: 'Supprimer' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(rules(page).getByRole('row', { name: /fusionnée/ })).toHaveCount(0)
  })

  test('en lecture seule sans le droit de gérer le workflow : aucune commande, une note', async ({
    page,
  }) => {
    await open(page, {}, ['project.read', 'project.settings.manage'])

    await expect(rules(page).getByRole('row', { name: /fusionnée/ })).toBeVisible()
    await expect(page.getByText(/Seules les personnes qui gèrent le workflow/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ajouter une règle' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Modifier la règle/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Supprimer la règle/ })).toHaveCount(0)
    await expect(rules(page).getByRole('switch')).toHaveCount(0)
  })

  test('avec le seul droit sur le workflow : les règles, ni dépôts ni événements', async ({
    page,
  }) => {
    await open(page, {}, ['project.read', 'project.workflow.manage'])

    await expect(rules(page)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ajouter une règle' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Dépôts liés' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Événements en échec' })).toHaveCount(0)
  })

  test('sans dépôt, la section dit de lier un dépôt avant de créer une règle', async ({ page }) => {
    await open(page, { links: [], automations: [] })

    await expect(
      page.getByText(/un dépôt lié est nécessaire avant de créer une règle/),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ajouter une règle' })).toHaveCount(0)
  })
})

test.describe('paramètres GitLab : événements en échec', () => {
  test('liste les événements avec leur cause en clair, et un compteur sur le titre', async ({
    page,
  }) => {
    await open(page)

    const heading = page.getByRole('heading', { level: 2, name: 'Événements en échec' })
    await expect(heading).toBeVisible()
    await expect(page.getByText('2 événements', { exact: true })).toBeVisible()
    const table = page.getByRole('table', { name: 'Événements GitLab en échec' })
    await expect(table.getByRole('row', { name: /Merge request/ })).toContainText(
      'GitLab injoignable',
    )
    await expect(table.getByRole('row', { name: /Merge request/ })).toContainText('6 essais')
    await expect(table.getByRole('row', { name: /Pipeline/ })).toContainText('Contenu non compris')
  })

  test('rejoue un événement et confirme sa remise dans la file', async ({ page }) => {
    const state = await open(page)

    await page
      .getByRole('row', { name: /Merge request/ })
      .getByRole('button', { name: /Rejouer/ })
      .click()

    await expect(page.getByText(/a été remis dans la file/)).toBeVisible()
    await expect(page.getByText('1 événement', { exact: true })).toBeVisible()
    expect(state.deadEvents.map((event) => event.id)).toEqual([GITLAB_IDS.eventB])
  })

  test("explique un rejeu refusé parce que l'événement n'est plus en échec", async ({ page }) => {
    await open(page, {
      failures: { [`POST ${API}/events/:id/replay`]: { status: 409, reason: 'event_not_dead' } },
    })

    await page
      .getByRole('button', { name: /Rejouer/ })
      .first()
      .click()

    await expect(page.getByText(/n'est plus en échec/)).toBeVisible()
  })

  test("montre un état vide, sans compteur, quand aucun événement n'a échoué", async ({ page }) => {
    await open(page, { deadEvents: [] })

    await expect(page.getByText('Aucun événement en échec')).toBeVisible()
    await expect(page.getByText(/^\d+ événements?$/)).toHaveCount(0)
  })

  test('la section est absente sans le droit de gérer les réglages', async ({ page }) => {
    await open(page, {}, ['project.read', 'project.workflow.manage'])

    await expect(page.getByRole('table', { name: 'Événements GitLab en échec' })).toHaveCount(0)
  })
})
