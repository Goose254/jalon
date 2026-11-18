import { type Page } from '@playwright/test'

import { GITLAB_IDS, installGitlabApi, type GitlabApiState } from '@tests/e2e/support/gitlabApi'
import {
  emptyDevelopment,
  inDays,
  populatedDevelopment,
  type MockDevelopment,
} from '@tests/e2e/support/gitlabData'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import {
  installPlanningScreens,
  installTicketScreens,
  WORKER_PERMISSIONS,
  type TicketsApiState,
} from '@tests/e2e/support/ticketsApi'
import { STATUS_IDS } from '@tests/e2e/support/ticketsData'

/** Gère les versions sans gérer les réglages du projet : la boîte de publication doit tout de même annoncer la release. */
const WORKER_PERMISSIONS_WITH_VERSIONS: string[] = [
  ...WORKER_PERMISSIONS,
  'project.versions.manage',
]

const BASE = `/projets/${PROJECT_IDS.alpha}/tickets`
const API = '/projects/:id/issues/:n/development'

const open = async (
  page: Page,
  over: Partial<GitlabApiState> = {},
  permissions: string[] = WORKER_PERMISSIONS,
  tickets: Partial<TicketsApiState> = {},
): Promise<GitlabApiState> => {
  await installTicketScreens(page, permissions, tickets)
  const state = await installGitlabApi(page, over)
  await page.goto(`${BASE}/2?tab=development`)

  return state
}

const withDevelopment = (panel: MockDevelopment): Partial<GitlabApiState> => ({
  development: { 2: panel },
})

test.describe('fiche du ticket : onglet Développement', () => {
  test("l'onglet est absent quand le projet n'a aucun dépôt lié", async ({ page }) => {
    await open(page, { links: [] })

    await expect(page.getByRole('tab', { name: /Commentaires/ })).toBeVisible()
    await expect(page.getByRole('tab', { name: /Développement/ })).toHaveCount(0)
    await expect(page.getByRole('tab', { name: /Commentaires/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  test("l'onglet est absent quand GitLab refuse la lecture", async ({ page }) => {
    await open(page, { failures: { [`GET ${API}`]: { status: 403 } } })

    await expect(page.getByRole('tab', { name: /Développement/ })).toHaveCount(0)
    await expect(page.getByRole('tab', { name: /Commentaires/ })).toBeVisible()
  })

  test("sans rien de lié, l'état vide explique que la clé du ticket suffit", async ({ page }) => {
    await open(page)

    await expect(page.getByRole('tab', { name: 'Développement', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(page.getByText("Rien n'est encore lié à ce ticket")).toBeVisible()
    await expect(page.getByText(/dont le nom ou le message cite ALP-2 apparaît ici/)).toBeVisible()
  })

  test('montre les demandes de fusion, branches, commits et releases, avec un compteur', async ({
    page,
  }) => {
    await open(page, withDevelopment(populatedDevelopment()))

    await expect(page.getByRole('tab', { name: 'Développement (4)' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 3, name: 'Merge requests (2)' })).toBeVisible()

    const merged = page.getByRole('listitem').filter({ hasText: '!12' })
    const title = merged.getByRole('link', { name: 'ALP-2 Page de connexion unifiée' })
    await expect(title).toHaveAttribute(
      'href',
      'https://gitlab.example.com/equipe/portail/-/merge_requests/12',
    )
    await expect(title).toHaveAttribute('target', '_blank')
    await expect(title).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(merged).toContainText('Fusionnée')
    await expect(merged).toContainText('alp-2-page-de-connexion')
    await expect(merged).toContainText('main')
    await expect(merged.getByRole('link', { name: /Pipeline : réussi/ })).toHaveAttribute(
      'href',
      'https://gitlab.example.com/equipe/portail/-/pipelines/9',
    )

    const pending = page.getByRole('listitem').filter({ hasText: '!15' })
    await expect(pending).toContainText('Ouverte')
    await expect(pending).toContainText('release/1.1')
    // Sans adresse, le titre et le pipeline restent du texte.
    await expect(pending.getByRole('link')).toHaveCount(0)
    await expect(pending).toContainText('Pipeline : échoué')
  })

  test('barre une branche supprimée et montre le pipeline de la branche active', async ({
    page,
  }) => {
    await open(page, withDevelopment(populatedDevelopment()))

    const branches = page.getByRole('region', { name: 'Branches (2)' })
    const gone = branches.getByRole('listitem').filter({ hasText: 'alp-2-page-de-connexion' })
    await expect(gone.getByRole('link', { name: 'alp-2-page-de-connexion' })).toHaveCSS(
      'text-decoration-line',
      'line-through',
    )
    await expect(gone).toContainText('Supprimée')
    await expect(gone).toContainText('3 commits au dernier envoi')
    const live = branches.getByRole('listitem').filter({ hasText: 'alp-2-relecture' })
    await expect(live).toContainText('Pipeline : en cours')
    await expect(live.getByRole('link', { name: 'alp-2-relecture' })).not.toHaveCSS(
      'text-decoration-line',
      'line-through',
    )
  })

  test('montre les commits en empreinte courte, puis la release', async ({ page }) => {
    await open(page, withDevelopment(populatedDevelopment()))

    const commits = page.getByRole('region', { name: 'Commit (1)' })
    const sha = commits.getByRole('link', { name: '9f3c2ab' })
    await expect(sha).toHaveAttribute(
      'href',
      'https://gitlab.example.com/equipe/portail/-/commit/9f3c2ab41d0e',
    )
    await expect(commits).toContainText('ALP-2 Unifie le formulaire de connexion')
    await expect(commits).toContainText('Sam Durand')
    await expect(commits).toContainText('il y a 3 jours')
    const releases = page.getByRole('region', { name: 'Release (1)' })
    await expect(releases.getByRole('link', { name: 'Version 1.1.0' })).toBeVisible()
    await expect(releases).toContainText('v1.1.0')
  })

  test('dit « 50 sur N » quand la liste des commits est tronquée', async ({ page }) => {
    const panel = populatedDevelopment()
    panel.commits = Array.from({ length: 50 }, (_unused, index) => ({
      ...populatedDevelopment().commits[0]!,
      sha: `${String(index).padStart(2, '0')}abcdef0123456789`,
      title: `Commit ${index}`,
    }))
    panel.commitCount = 120
    await open(page, withDevelopment(panel))

    await expect(
      page.getByRole('heading', { level: 3, name: 'Commits (50 sur 120)' }),
    ).toBeVisible()
    await expect(page.getByRole('region', { name: /Commits/ }).getByRole('listitem')).toHaveCount(
      50,
    )
  })

  test('une adresse qui ne commence pas par http reste du texte', async ({ page }) => {
    const panel = populatedDevelopment()
    panel.mergeRequests[0]!.webUrl = 'javascript:alert(1)'
    await open(page, withDevelopment(panel))

    const merged = page.getByRole('listitem').filter({ hasText: '!12' })
    await expect(merged.getByText('ALP-2 Page de connexion unifiée')).toBeVisible()
    await expect(merged.getByRole('link', { name: 'ALP-2 Page de connexion unifiée' })).toHaveCount(
      0,
    )
  })
})

test.describe('fiche du ticket : créer depuis GitLab', () => {
  test('les actions manquent sans le droit de modifier le ticket, ou sans dépôt actif', async ({
    page,
  }) => {
    await open(page, {}, ['project.read', 'project.settings.manage'])
    await expect(page.getByRole('tab', { name: /Développement/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Créer une branche' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Créer une merge request' })).toHaveCount(0)

    const other = await page.context().newPage()
    await installTicketScreens(other)
    const state = await installGitlabApi(other)
    state.links.forEach((entry) => {
      entry.enabled = false
    })
    await other.goto(`${BASE}/2?tab=development`)
    await expect(other.getByRole('tab', { name: /Développement/ })).toBeVisible()
    await expect(other.getByRole('button', { name: 'Créer une branche' })).toHaveCount(0)
  })

  test('crée une branche au nom proposé, puis montre son lien et recharge le panneau', async ({
    page,
  }) => {
    const state = await open(page)

    await page.getByRole('button', { name: 'Créer une branche' }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer une branche' })
    await expect(dialog.getByLabel('Nom de la branche')).toHaveValue('alp-2-page-de-connexion')
    await expect(dialog.getByLabel('Dépôt')).toHaveCount(0)
    await expect(dialog.getByLabel('Branche de départ')).toHaveAttribute(
      'placeholder',
      'Branche par défaut du dépôt',
    )
    await dialog.getByRole('button', { name: 'Créer la branche' }).click()

    await expect(dialog.getByText('La branche a été créée sur GitLab.')).toBeVisible()
    await expect(dialog.getByRole('link', { name: 'alp-2-page-de-connexion' })).toHaveAttribute(
      'href',
      'https://gitlab.example.com/equipe/portail/-/tree/alp-2-page-de-connexion',
    )
    expect(state.sent[`POST ${API}/branches`]?.at(-1)).toEqual({
      linkId: GITLAB_IDS.linkApp,
      name: 'alp-2-page-de-connexion',
    })
    await dialog.getByRole('button', { name: 'Fermer' }).click()
    await expect(page.getByRole('tab', { name: 'Développement (1)' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Branche (1)' })).toBeVisible()
  })

  test('bloque un nom de branche invalide avant tout envoi, au fil de la saisie', async ({
    page,
  }) => {
    const state = await open(page)

    await page.getByRole('button', { name: 'Créer une branche' }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer une branche' })
    const name = dialog.getByLabel('Nom de la branche')
    for (const invalid of ['mauvais nom', 'a..b', 'fin/', '-debut', 'x.lock', '']) {
      await name.fill(invalid)
      await expect(dialog.getByText(/Nom invalide/)).toBeVisible()
      await dialog.getByRole('button', { name: 'Créer la branche' }).click()
    }
    expect(state.sent[`POST ${API}/branches`]).toBeUndefined()

    await name.fill('alp-2/correctif')
    await expect(dialog.getByText(/Nom invalide/)).toHaveCount(0)
  })

  test('explique « branch_exists » près du nom, et « ref_not_found » près du départ', async ({
    page,
  }) => {
    await open(page)

    await page.getByRole('button', { name: 'Créer une branche' }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer une branche' })
    await dialog.getByLabel('Nom de la branche').fill('alp-2-existe')
    await dialog.getByRole('button', { name: 'Créer la branche' }).click()
    await expect(
      dialog.getByText('Une branche de ce nom existe déjà dans ce dépôt. Choisissez un autre nom.'),
    ).toBeVisible()
  })

  test('explique un départ introuvable et un GitLab injoignable', async ({ page }) => {
    const state = await open(page)
    state.failures[`POST ${API}/branches`] = { status: 409, reason: 'ref_not_found' }

    await page.getByRole('button', { name: 'Créer une branche' }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer une branche' })
    await dialog.getByLabel('Branche de départ').fill('inconnue')
    await dialog.getByRole('button', { name: 'Créer la branche' }).click()
    await expect(dialog.getByText(/départ est introuvable/)).toBeVisible()
    expect(state.sent[`POST ${API}/branches`]?.at(-1)).toMatchObject({ ref: 'inconnue' })

    state.failures[`POST ${API}/branches`] = { status: 502, reason: 'gitlab_unreachable' }
    await dialog.getByLabel('Branche de départ').fill('develop')
    await dialog.getByRole('button', { name: 'Créer la branche' }).click()
    await expect(dialog.getByText(/GitLab n'est pas joignable/)).toBeVisible()
  })

  test('propose le choix du dépôt quand plusieurs sont actifs', async ({ page }) => {
    const state = await open(page)
    state.links[1]!.enabled = true
    await page.reload()

    await page.getByRole('button', { name: 'Créer une branche' }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer une branche' })
    await dialog.getByLabel('Dépôt').selectOption({ label: 'equipe/documentation' })
    await dialog.getByRole('button', { name: 'Créer la branche' }).click()

    await expect(dialog.getByText('La branche a été créée sur GitLab.')).toBeVisible()
    expect(state.sent[`POST ${API}/branches`]?.at(-1)).toMatchObject({
      linkId: GITLAB_IDS.linkDocs,
    })
  })

  test('crée une merge request depuis une branche du ticket', async ({ page }) => {
    const state = await open(page, withDevelopment(populatedDevelopment()))

    await page.getByRole('button', { name: 'Créer une merge request' }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer une merge request' })
    await expect(dialog.getByLabel('Titre')).toHaveValue('ALP-2 Page de connexion')
    await expect(dialog.getByLabel('Branche cible')).toHaveAttribute(
      'placeholder',
      'Branche par défaut du dépôt',
    )
    // Une branche supprimée n'est pas proposée comme source.
    await expect(dialog.getByLabel('Branche source').locator('option')).toHaveText([
      'Choisir une branche du ticket',
      'alp-2-relecture',
    ])
    await dialog.getByRole('button', { name: 'Créer la merge request' }).click()
    await expect(dialog.getByText('Choisissez la branche à fusionner.')).toBeVisible()

    await dialog.getByLabel('Branche source').selectOption('alp-2-relecture')
    await dialog.getByRole('button', { name: 'Créer la merge request' }).click()

    await expect(dialog.getByText('La merge request a été créée sur GitLab.')).toBeVisible()
    await expect(dialog.getByRole('link', { name: /!32 ALP-2 Page de connexion/ })).toHaveAttribute(
      'href',
      'https://gitlab.example.com/equipe/portail/-/merge_requests/32',
    )
    expect(state.sent[`POST ${API}/merge-requests`]?.at(-1)).toEqual({
      linkId: GITLAB_IDS.linkApp,
      sourceBranch: 'alp-2-relecture',
      title: 'ALP-2 Page de connexion',
    })
    await dialog.getByRole('button', { name: 'Fermer' }).click()
    await expect(page.getByRole('heading', { level: 3, name: 'Merge requests (3)' })).toBeVisible()
  })

  test('explique « merge_request_exists » et prévient quand aucune branche du ticket existe', async ({
    page,
  }) => {
    const panel = emptyDevelopment()
    panel.branches.push({
      linkId: GITLAB_IDS.linkApp,
      repository: 'equipe/portail',
      name: 'alp-2-doublon',
      webUrl: null,
      deleted: false,
      lastPushCommits: null,
      pipeline: null,
    })
    await open(page, withDevelopment(panel))

    await page.getByRole('button', { name: 'Créer une merge request' }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer une merge request' })
    await dialog.getByLabel('Branche source').selectOption('alp-2-doublon')
    await dialog.getByLabel('Branche cible').fill('main')
    await dialog.getByRole('button', { name: 'Créer la merge request' }).click()
    await expect(
      dialog.getByText('Une merge request existe déjà pour cette branche.'),
    ).toBeVisible()
  })

  test('sans branche liée, la boîte de merge request le dit', async ({ page }) => {
    await open(page)

    await page.getByRole('button', { name: 'Créer une merge request' }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer une merge request' })
    await expect(
      dialog.getByText(/Aucune branche de ce dépôt n'est liée à ce ticket/),
    ).toBeVisible()
  })

  test('une merge request refusée par GitLab est expliquée', async ({ page }) => {
    const state = await open(page, withDevelopment(populatedDevelopment()))
    state.failures[`POST ${API}/merge-requests`] = { status: 409, reason: 'merge_request_rejected' }

    await page.getByRole('button', { name: 'Créer une merge request' }).click()
    const dialog = page.getByRole('dialog', { name: 'Créer une merge request' })
    await dialog.getByLabel('Branche source').selectOption('alp-2-relecture')
    await dialog.getByRole('button', { name: 'Créer la merge request' }).click()
    await expect(dialog.getByText(/GitLab a refusé la merge request/)).toBeVisible()
  })
})

test.describe('historique : déplacement automatique', () => {
  const automatic = {
    id: 'a0000000-0000-4000-8000-000000000901',
    field: 'status',
    before: { id: STATUS_IDS.doing, name: 'En cours' },
    after: {
      id: STATUS_IDS.done,
      name: 'Terminé',
      source: {
        system: 'gitlab',
        mergeRequest: {
          iid: 12,
          title: 'ALP-2 Page de connexion unifiée',
          url: 'https://gitlab.example.com/equipe/portail/-/merge_requests/12',
          repository: 'equipe/portail',
        },
      },
    },
    actor: null,
    createdAt: inDays(-1),
  }

  test('une ligne sans auteur nomme la merge request et porte la marque GitLab', async ({
    page,
  }) => {
    await installTicketScreens(page, WORKER_PERMISSIONS, {
      history: { 2: [automatic as never] },
    })
    await installGitlabApi(page, { links: [] })
    await page.goto(`${BASE}/2?tab=history`)

    const line = page.getByRole('listitem').filter({ hasText: 'Déplacé automatiquement' })
    await expect(line).toContainText(
      'Déplacé automatiquement vers Terminé par la merge request !12 ALP-2 Page de connexion unifiée (equipe/portail)',
    )
    await expect(
      line.getByRole('link', { name: '!12 ALP-2 Page de connexion unifiée' }),
    ).toHaveAttribute('href', 'https://gitlab.example.com/equipe/portail/-/merge_requests/12')
    await expect(line.locator('svg')).toHaveCount(1)
    await expect(line).toContainText('En cours')
    await expect(line).not.toContainText('Un compte supprimé')
  })

  test('un changement sans auteur qui ne vient pas de GitLab ne plante pas la liste', async ({
    page,
  }) => {
    await installTicketScreens(page, WORKER_PERMISSIONS, {
      history: { 2: [{ ...automatic, after: { id: STATUS_IDS.done, name: 'Terminé' } } as never] },
    })
    await installGitlabApi(page, { links: [] })
    await page.goto(`${BASE}/2?tab=history`)

    await expect(page.getByText('Un compte supprimé')).toBeVisible()
    await expect(page.getByText('Déplacé automatiquement')).toHaveCount(0)
  })
})

test.describe('version : publication avec un dépôt qui crée les releases', () => {
  const release = async (page: Page, gitlabReleaseSync: boolean): Promise<void> => {
    const { releases } = await installPlanningScreens(page, WORKER_PERMISSIONS_WITH_VERSIONS)
    releases.gitlabReleaseSync = gitlabReleaseSync
    await page.goto(`/projets/${PROJECT_IDS.alpha}/versions`)
    await page.getByRole('button', { name: 'Actions sur la version 1.1' }).click()
    await page.getByRole('menuitem', { name: 'Publier' }).click()
  }

  test('la boîte annonce la création de la release GitLab, sans le droit sur les réglages', async ({
    page,
  }) => {
    await release(page, true)

    const dialog = page.getByRole('dialog', { name: 'Publier 1.1' })
    await expect(
      dialog.getByText(
        'Une release GitLab sera créée si une étiquette (tag) de ce nom existe dans un dépôt lié.',
      ),
    ).toBeVisible()
  })

  test("sans réglage de création, ou sans dépôt actif, la boîte n'en dit rien", async ({
    page,
  }) => {
    await release(page, false)

    const dialog = page.getByRole('dialog', { name: 'Publier 1.1' })
    await expect(dialog.getByText('Publier la version')).toBeVisible()
    await expect(dialog.getByText(/release GitLab sera créée/)).toHaveCount(0)
  })
})
