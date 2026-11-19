import { type Page } from '@playwright/test'

import { GITLAB_IDS, installGitlabApi, type GitlabApiState } from '@tests/e2e/support/gitlabApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSettingsApi, MANAGER_KEYS } from '@tests/e2e/support/settingsApi'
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

const row = (page: Page, name: RegExp) =>
  page.getByRole('table', { name: 'Dépôts GitLab liés au projet' }).getByRole('row', { name })

test.describe('paramètres GitLab : dépôts liés', () => {
  test('la section apparaît dans la navigation avec un droit de gestion, pas sans', async ({
    page,
  }) => {
    await open(page, {}, ['project.read', 'project.settings.manage'])
    await expect(page.getByRole('link', { name: 'GitLab' })).toBeVisible()

    await page.unroute('**/*')
    const other = await page.context().newPage()
    await installSettingsApi(other, { permissions: ['project.read', 'project.fields.manage'] })
    await installGitlabApi(other)
    await other.goto(`/projets/${PROJECT_IDS.alpha}/parametres/champs`)
    await expect(other.getByRole('link', { name: 'GitLab' })).toHaveCount(0)
  })

  test('liste les dépôts : chemin en lien extérieur sûr, connexion, état, releases et resynchronisation', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await open(page, {
      health: { [GITLAB_IDS.linkApp]: 'hook_url_changed', [GITLAB_IDS.linkDocs]: 'hook_disabled' },
    })

    const app = row(page, /equipe\/portail/)
    const anchor = app.getByRole('link', { name: 'equipe/portail' })
    await expect(anchor).toHaveAttribute('href', 'https://gitlab.example.com/equipe/portail')
    await expect(anchor).toHaveAttribute('target', '_blank')
    await expect(anchor).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(app).toContainText("GitLab de l'équipe")
    await expect(app).toContainText('Actif')
    await expect(app).toContainText('Resynchronisé')
    await expect(app.getByRole('switch', { name: 'Lire les releases' })).toBeChecked()
    await expect(app.getByRole('switch', { name: 'Créer les releases' })).not.toBeChecked()

    const docs = row(page, /equipe\/documentation/)
    await expect(docs.getByRole('link')).toHaveCount(0)
    await expect(docs).toContainText('Désactivé')
    await expect(docs).toContainText('Jamais resynchronisé')
    expect(
      await page
        .getByRole('table', { name: 'Dépôts GitLab liés au projet' })
        .evaluate(
          (element) => element.parentElement!.scrollWidth <= element.parentElement!.clientWidth,
        ),
    ).toBe(true)
  })

  const states: [string, string, RegExp | null][] = [
    ['ok', 'Fonctionne', null],
    ['hook_missing', 'Webhook absent', /n'existe plus sur GitLab/],
    ['hook_disabled', 'Webhook inactif', /GitLab a désactivé le webhook/],
    ['hook_url_changed', 'Webhook modifié', /pointe vers une autre adresse/],
    ['project_missing', 'Dépôt absent', /n'existe plus, ou le jeton/],
    ['token_rejected', 'Jeton refusé', /refuse le jeton de la connexion/],
    ['unreachable', 'Injoignable', /n'a pas pu joindre GitLab/],
  ]
  for (const [state, label, explanation] of states) {
    test(`santé « ${state} » : libellé propre et explication`, async ({ page }) => {
      await open(page, { health: { [GITLAB_IDS.linkApp]: state } })

      const app = row(page, /equipe\/portail/)
      await expect(app.getByText(label, { exact: true })).toBeVisible()
      if (explanation !== null) {
        await expect(app.getByText(explanation)).toBeVisible()
      }
    })
  }

  test("une santé illisible s'affiche sans bloquer la ligne", async ({ page }) => {
    await open(page, {
      failures: { [`GET ${API}/links/:id/health`]: { status: 502, reason: 'gitlab_unreachable' } },
    })

    await expect(row(page, /equipe\/portail/).getByText('Non vérifié')).toBeVisible()
  })

  test('désactive puis active un lien, et règle les releases', async ({ page }) => {
    const state = await open(page)

    await row(page, /equipe\/portail/)
      .getByRole('button', { name: /Actions du dépôt/ })
      .click()
    await page.getByRole('menuitem', { name: 'Désactiver le lien' }).click()
    await expect(row(page, /equipe\/portail/)).toContainText('Désactivé')
    expect(state.sent[`PATCH ${API}/links/:id`]?.at(-1)).toEqual({ enabled: false })

    await row(page, /equipe\/portail/)
      .getByRole('button', { name: /Actions du dépôt/ })
      .click()
    await page.getByRole('menuitem', { name: 'Activer le lien' }).click()
    await expect(row(page, /equipe\/portail/)).toContainText('Actif')

    await row(page, /equipe\/portail/)
      .getByRole('switch', { name: 'Créer les releases' })
      .click()
    await expect(
      row(page, /equipe\/portail/).getByRole('switch', { name: 'Créer les releases' }),
    ).toBeChecked()
    expect(state.sent[`PATCH ${API}/links/:id`]?.at(-1)).toEqual({ syncReleasesOut: true })
  })

  test('resynchronise un lien et montre les comptes relus', async ({ page }) => {
    await open(page)

    await row(page, /equipe\/portail/)
      .getByRole('button', { name: /Actions du dépôt/ })
      .click()
    await page.getByRole('menuitem', { name: 'Resynchroniser' }).click()

    await expect(
      page.getByText(
        'Resynchronisation de equipe/portail terminée : 3 merge requests relues et 1 étiquette relue.',
      ),
    ).toBeVisible()
  })

  test('la limite de débit de la resynchronisation est expliquée', async ({ page }) => {
    await open(page, { reconcileLimited: true })

    await row(page, /equipe\/portail/)
      .getByRole('button', { name: /Actions du dépôt/ })
      .click()
    await page.getByRole('menuitem', { name: 'Resynchroniser' }).click()

    await expect(page.getByText(/Trop de demandes en peu de temps/)).toBeVisible()
  })

  test('délie un dépôt : la confirmation parle du webhook, puis montre son retrait', async ({
    page,
  }) => {
    await open(page)

    await row(page, /equipe\/portail/)
      .getByRole('button', { name: /Actions du dépôt/ })
      .click()
    await page.getByRole('menuitem', { name: 'Délier le dépôt' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Délier le dépôt equipe/portail ?' })
    await expect(dialog.getByText(/webhook sera supprimé sur GitLab/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Délier', exact: true }).click()

    await expect(dialog.getByText(/le webhook a été supprimé sur GitLab/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Fermer' }).click()
    await expect(row(page, /equipe\/portail/)).toHaveCount(0)
  })

  test("signale un webhook resté sur GitLab quand il n'a pas pu être retiré", async ({ page }) => {
    await open(page, { hookRemoved: false })

    await row(page, /equipe\/portail/)
      .getByRole('button', { name: /Actions du dépôt/ })
      .click()
    await page.getByRole('menuitem', { name: 'Délier le dépôt' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Délier le dépôt equipe/portail ?' })
    await dialog.getByRole('button', { name: 'Délier', exact: true }).click()

    await expect(dialog.getByText(/le webhook y est resté/)).toBeVisible()
  })

  test('lie un dépôt avec les deux réglages de release', async ({ page }) => {
    const state = await open(page)

    await page.getByRole('button', { name: 'Lier un dépôt' }).click()
    const dialog = page.getByRole('dialog', { name: 'Lier un dépôt GitLab' })
    await dialog.getByLabel('Projet GitLab').fill('equipe/outils')
    await expect(dialog.getByText(/marque cette version comme publiée dans Jalon/)).toBeVisible()
    await expect(dialog.getByText(/crée la release GitLab du même nom/)).toBeVisible()
    await dialog.getByRole('switch', { name: 'Créer les releases' }).click()
    await dialog
      .getByLabel('Connexion')
      .selectOption({ label: "GitLab de l'équipe (https://gitlab.example.com)" })
    await dialog.getByRole('button', { name: 'Lier le dépôt' }).click()

    await expect(dialog).toHaveCount(0)
    await expect(row(page, /equipe\/outils/)).toBeVisible()
    expect(state.sent[`POST ${API}/links`]?.at(-1)).toEqual({
      connectionId: GITLAB_IDS.team,
      project: 'equipe/outils',
      webhook: true,
      syncReleasesIn: false,
      syncReleasesOut: true,
    })
  })

  const refusals: [string, string, RegExp][] = [
    ['gitlab_project_not_found', 'missing/project', /n'existe pas, ou le jeton de la connexion/],
    ['gitlab_link_exists', 'equipe/portail', /déjà lié à ce projet/],
    ['hook_forbidden', 'refused/hook', /rôle Maintainer ou Owner/],
    ['gitlab_unreachable', 'down/repo', /GitLab n'est pas joignable/],
  ]
  for (const [reason, project, message] of refusals) {
    test(`explique le refus « ${reason} » en liant un dépôt`, async ({ page }) => {
      await open(page)

      await page.getByRole('button', { name: 'Lier un dépôt' }).click()
      const dialog = page.getByRole('dialog', { name: 'Lier un dépôt GitLab' })
      await dialog.getByLabel('Connexion').selectOption({ index: 1 })
      await dialog.getByLabel('Projet GitLab').fill(project)
      await dialog.getByRole('button', { name: 'Lier le dépôt' }).click()

      await expect(dialog.getByText(message)).toBeVisible()
    })
  }

  test('demande une connexion et un projet avant tout envoi', async ({ page }) => {
    const state = await open(page)

    await page.getByRole('button', { name: 'Lier un dépôt' }).click()
    const dialog = page.getByRole('dialog', { name: 'Lier un dépôt GitLab' })
    await dialog.getByRole('button', { name: 'Lier le dépôt' }).click()
    await expect(dialog.getByText('Choisissez une connexion.')).toBeVisible()
    expect(state.sent[`POST ${API}/links`]).toBeUndefined()
  })

  test("sans connexion, un non-administrateur est renvoyé vers un administrateur de l'instance", async ({
    page,
  }) => {
    await open(page, { connections: [] })

    await page.getByRole('button', { name: 'Lier un dépôt' }).click()
    const dialog = page.getByRole('dialog', { name: 'Lier un dépôt GitLab' })
    await expect(
      dialog.getByText("Demandez à un administrateur de l'instance d'en ajouter une.", {
        exact: false,
      }),
    ).toBeVisible()
    await expect(dialog.getByRole('link')).toHaveCount(0)
  })

  test('sans connexion, un administrateur reçoit le lien vers les intégrations', async ({
    page,
  }) => {
    await open(page, { connections: [], instancePermissions: ['instance.integrations.manage'] })

    await page.getByRole('button', { name: 'Lier un dépôt' }).click()
    const dialog = page.getByRole('dialog', { name: 'Lier un dépôt GitLab' })
    await expect(dialog.getByText(/Ajoutez-en une dans l'administration/)).toBeVisible()
    await expect(dialog.getByRole('link', { name: 'Ouvrir les intégrations' })).toHaveAttribute(
      'href',
      '/administration/integrations',
    )
  })

  test('un projet sans dépôt montre un état vide', async ({ page }) => {
    await open(page, { links: [] })

    await expect(page.getByText('Aucun dépôt lié')).toBeVisible()
  })

  test("un refus 403 à la lecture des dépôts s'affiche dans la section", async ({ page }) => {
    await open(page, { failures: { [`GET ${API}/links`]: { status: 403 } } })

    await expect(page.getByText(/n'avez plus le droit/).first()).toBeVisible()
  })
})
