import { type Page } from '@playwright/test'

import {
  GITLAB_IDS,
  installGitlabApi,
  seedGitlab,
  type GitlabApiState,
} from '@tests/e2e/support/gitlabApi'
import { link } from '@tests/e2e/support/gitlabData'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSettingsApi, MANAGER_KEYS } from '@tests/e2e/support/settingsApi'
import { expect, test } from '@tests/e2e/support/test'

const PATH = `/projets/${PROJECT_IDS.alpha}/parametres/gitlab`
const API = '/projects/:id/gitlab'

/** Un projet dont le seul dépôt est lié sans webhook. */
const manualLinks = () => [
  link(GITLAB_IDS.linkApp, PROJECT_IDS.alpha, 'equipe/portail', { webhook: false }),
]

const open = async (page: Page, over: Partial<GitlabApiState> = {}): Promise<GitlabApiState> => {
  await installSettingsApi(page, { permissions: MANAGER_KEYS })
  const state = await installGitlabApi(page, over)
  await page.goto(PATH)

  return state
}

const row = (page: Page, name: RegExp) =>
  page.getByRole('table', { name: 'Dépôts GitLab liés au projet' }).getByRole('row', { name })

const openDialog = async (page: Page, project: string) => {
  await page.getByRole('button', { name: 'Lier un dépôt' }).click()
  const dialog = page.getByRole('dialog', { name: 'Lier un dépôt GitLab' })
  await dialog.getByLabel('Connexion').selectOption({ index: 1 })
  await dialog.getByLabel('Projet GitLab').fill(project)

  return dialog
}

test.describe('paramètres GitLab : lien sans webhook', () => {
  test('le choix du mode est proposé, le webhook par défaut, et le mode manuel est envoyé', async ({
    page,
  }) => {
    const state = await open(page)
    const dialog = await openDialog(page, 'equipe/outils')

    await expect(
      dialog.getByRole('radio', { name: /Recevoir les événements par webhook/ }),
    ).toBeChecked()
    await expect(dialog.getByText(/GitLab prévient Jalon en direct/)).toBeVisible()
    await expect(dialog.getByText(/Rien n'est enregistré sur GitLab/)).toBeVisible()
    await dialog.getByText('Sans webhook, synchronisation manuelle', { exact: true }).click()
    await dialog.getByRole('button', { name: 'Lier le dépôt' }).click()

    await expect(dialog).toHaveCount(0)
    expect(state.sent[`POST ${API}/links`]?.at(-1)).toMatchObject({
      project: 'equipe/outils',
      webhook: false,
    })
    const created = row(page, /equipe\/outils/)
    await expect(created.getByText('Synchronisation manuelle')).toBeVisible()
  })

  const refusals: [string, string, RegExp, boolean][] = [
    ['hook_forbidden', 'refused/hook', /rôle Maintainer ou Owner.*administrateur GitLab/, false],
    [
      'hook_url_rejected local_address',
      'blocked/local',
      /refusé l'adresse http:\/\/10\.0\.0\.5:5180/,
      true,
    ],
    [
      'hook_url_rejected unresolved_host',
      'blocked/unresolved',
      /n'arrive pas à en résoudre le nom/,
      true,
    ],
    ['hook_url_rejected invalid_url', 'blocked/invalid', /ne la trouve pas valide/, true],
    ['hook_url_rejected other', 'blocked/other', /sans en donner la raison/, true],
    [
      'app_origin_unreachable',
      'local/origin',
      /configuré à l'adresse http:\/\/localhost:5180/,
      true,
    ],
  ]
  for (const [name, project, message, offer] of refusals) {
    test(`le refus ${name} dit la cause, ce qu'il faut vérifier et l'alternative`, async ({
      page,
    }) => {
      await open(page)
      const dialog = await openDialog(page, project)
      await dialog.getByRole('button', { name: 'Lier le dépôt' }).click()

      await expect(dialog.getByText(message)).toBeVisible()
      await expect(
        dialog.getByText(/liez le dépôt sans webhook|Sinon, liez le dépôt sans webhook/),
      ).toBeVisible()
      await expect(dialog.getByRole('button', { name: 'Lier sans webhook' })).toHaveCount(
        offer ? 1 : 0,
      )
    })
  }

  test('« Lier sans webhook » renvoie la demande sans webhook et lie le dépôt', async ({
    page,
  }) => {
    const state = await open(page)
    const dialog = await openDialog(page, 'local/origin')
    await dialog.getByRole('button', { name: 'Lier le dépôt' }).click()
    await dialog.getByRole('button', { name: 'Lier sans webhook' }).click()

    await expect(dialog).toHaveCount(0)
    const bodies = state.sent[`POST ${API}/links`] ?? []
    expect(bodies.map((body) => (body as { webhook: boolean }).webhook)).toEqual([true, false])
    await expect(row(page, /local\/origin/).getByText('Synchronisation manuelle')).toBeVisible()
  })

  test('la liste montre le mode manuel, son état et une resynchronisation en évidence', async ({
    page,
  }) => {
    await open(page, { links: manualLinks() })

    const manual = row(page, /equipe\/portail/)
    await expect(manual.getByText('Synchronisation manuelle')).toBeVisible()
    await expect(manual.getByText(/Aucun webhook : Jalon relit GitLab/)).toBeVisible()
    await expect(manual.getByText('Fonctionne')).toHaveCount(0)
    await manual.getByRole('button', { name: 'Resynchroniser' }).click()

    await expect(
      page.getByText(
        'Resynchronisation de equipe/portail terminée : 3 merge requests relues, 1 étiquette relue, 2 branches liées à un ticket et 4 commits relus.',
      ),
    ).toBeVisible()
  })

  test('un dépôt avec webhook ne porte pas la pastille manuelle', async ({ page }) => {
    await open(page)

    const app = row(page, /equipe\/portail/)
    await expect(app.getByText('Fonctionne')).toBeVisible()
    await expect(app.getByText('Synchronisation manuelle')).toHaveCount(0)
    await expect(app.getByRole('button', { name: 'Resynchroniser' })).toHaveCount(0)
  })

  test('active le webhook depuis le menu du dépôt', async ({ page }) => {
    const state = await open(page, { links: manualLinks() })

    await row(page, /equipe\/portail/)
      .getByRole('button', { name: /Actions du dépôt/ })
      .click()
    await page.getByRole('menuitem', { name: 'Activer le webhook' }).click()

    await expect(page.getByText(/Le webhook de equipe\/portail est enregistré/)).toBeVisible()
    expect(state.sent[`POST ${API}/links/:id/register-webhook`]).toBeUndefined()
    expect(state.links[0]?.webhook).toBe(true)
    await expect(row(page, /equipe\/portail/).getByText('Synchronisation manuelle')).toHaveCount(0)
    await row(page, /equipe\/portail/)
      .getByRole('button', { name: /Actions du dépôt/ })
      .click()
    await expect(page.getByRole('menuitem', { name: 'Activer le webhook' })).toHaveCount(0)
  })

  test("explique le refus de l'activation du webhook", async ({ page }) => {
    await open(page, {
      links: manualLinks(),
      failures: {
        [`POST ${API}/links/:id/register-webhook`]: { status: 409, reason: 'hook_forbidden' },
      },
    })

    await row(page, /equipe\/portail/)
      .getByRole('button', { name: /Actions du dépôt/ })
      .click()
    await page.getByRole('menuitem', { name: 'Activer le webhook' }).click()

    await expect(page.getByText(/rôle Maintainer ou Owner/)).toBeVisible()
  })

  test("les automatisations disent ce que la resynchronisation applique quand aucun dépôt n'a de webhook", async ({
    page,
  }) => {
    await open(page, { links: manualLinks() })

    await expect(page.getByText(/Aucun dépôt de ce projet n'a de webhook/)).toBeVisible()
  })

  test('pas de remarque sur les automatisations quand un dépôt a son webhook', async ({ page }) => {
    const seed = seedGitlab()
    await open(page, {
      links: [...manualLinks(), { ...seed.links[1]!, enabled: true }],
    })

    await expect(page.getByRole('table', { name: "Règles d'automatisation" })).toBeVisible()
    await expect(page.getByText(/Aucun dépôt de ce projet n'a de webhook/)).toHaveCount(0)
  })

  test('délier un dépôt sans webhook ne parle pas de webhook sur GitLab', async ({ page }) => {
    await open(page, { links: manualLinks() })

    await row(page, /equipe\/portail/)
      .getByRole('button', { name: /Actions du dépôt/ })
      .click()
    await page.getByRole('menuitem', { name: 'Délier le dépôt' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Délier le dépôt equipe/portail ?' })
    await expect(dialog.getByText(/lié sans webhook : rien n'est à retirer/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Délier', exact: true }).click()

    await expect(dialog.getByText(/Il n'avait pas de webhook/)).toBeVisible()
  })
})
