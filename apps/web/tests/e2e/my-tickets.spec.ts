import { type Page } from '@playwright/test'

import { installFiltersApi, savedFilter, type FiltersApiState } from '@tests/e2e/support/filtersApi'
import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { project } from '@tests/e2e/support/projectsData'
import { expect, test } from '@tests/e2e/support/test'
import {
  installTicketsApi,
  WORKER_PERMISSIONS,
  type TicketsApiState,
} from '@tests/e2e/support/ticketsApi'
import { issue, PEOPLE } from '@tests/e2e/support/ticketsData'

const table = (page: Page) => page.getByRole('table', { name: 'Mes tickets' })

const keys = (page: Page): Promise<string[]> =>
  table(page).locator('tbody tr td:first-child').allTextContents()

/** Deux projets lisibles : celui des tickets de travail et une application mobile. */
const installProjects = async (page: Page): Promise<void> => {
  await installProjectsApi(page, {
    projects: [
      project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', { permissions: WORKER_PERMISSIONS }),
      project(PROJECT_IDS.beta, 'BET', 'Application mobile', { permissions: ['project.read'] }),
    ],
  })
}

const open = async (
  page: Page,
  tickets: Partial<TicketsApiState> = {},
  filters: Partial<FiltersApiState> = {},
  path: string = '/mes-tickets',
): Promise<FiltersApiState> => {
  await installProjects(page)
  await installTicketsApi(page, tickets)
  const state = await installFiltersApi(page, filters)
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1, name: 'Mes tickets' })).toBeVisible()

  return state
}

const tab = (page: Page, name: string) => page.getByRole('tab', { name })

test.describe('Mes tickets', () => {
  test('une entrée du groupe Espace de travail y mène', async ({ page }) => {
    await installProjects(page)
    await installTicketsApi(page)
    await installFiltersApi(page)
    await page.goto('/projets')

    const nav = page.getByRole('navigation', { name: 'Navigation principale' })
    await nav.getByRole('link', { name: 'Mes tickets' }).click()

    await expect(page).toHaveURL(/\/mes-tickets$/)
    await expect(nav.getByRole('link', { name: 'Mes tickets' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  test('« Assignés à moi » par défaut, tickets non terminés, avec le projet de chaque ligne', async ({
    page,
  }) => {
    await open(page)

    await expect(tab(page, 'Assignés à moi')).toHaveAttribute('aria-selected', 'true')
    await expect.poll(() => keys(page)).toEqual(['BET-1', 'ALP-3'])
    await expect(table(page).getByRole('row', { name: /BET-1/ })).toContainText('BET')
    await expect(table(page).getByRole('row', { name: /BET-1/ })).toContainText(
      'Application mobile',
    )
    await expect(table(page).getByRole('row', { name: /ALP-3/ })).toContainText(
      'Refonte du portail',
    )
  })

  test("les tickets terminés ne viennent qu'à la demande", async ({ page }) => {
    await open(page)
    await expect.poll(() => keys(page)).toEqual(['BET-1', 'ALP-3'])

    await page.getByRole('checkbox', { name: 'Afficher aussi les tickets terminés' }).check()

    await expect(page).toHaveURL(/category=todo&category=in_progress&category=done/)
    await expect.poll(() => keys(page)).toContain('BET-2')
    // Les trois avancements ne restreignent rien : pas de pastille.
    await expect(page.getByRole('group', { name: 'Filtres actifs' })).toHaveCount(0)

    await page.getByRole('checkbox', { name: 'Afficher aussi les tickets terminés' }).uncheck()
    await expect.poll(() => keys(page)).toEqual(['BET-1', 'ALP-3'])
  })

  test("les onglets changent de vue et la vue vit dans l'adresse", async ({ page }) => {
    await open(page)

    await tab(page, 'Créés par moi').click()
    await expect(page).toHaveURL(/vue=created/)
    await expect(tab(page, 'Créés par moi')).toHaveAttribute('aria-selected', 'true')
    await expect.poll(() => keys(page)).toContain('BET-3')
    await expect.poll(() => keys(page)).not.toContain('BET-4')

    await tab(page, 'Que je suis').click()
    await expect(page).toHaveURL(/vue=following/)
    await expect.poll(() => keys(page)).toEqual(['BET-4'])

    await tab(page, 'Assignés à moi').click()
    await expect(page).not.toHaveURL(/vue=/)
    await expect.poll(() => keys(page)).toEqual(['BET-1', 'ALP-3'])

    await page.goto('/mes-tickets?vue=following')
    await expect(tab(page, 'Que je suis')).toHaveAttribute('aria-selected', 'true')
    await expect.poll(() => keys(page)).toEqual(['BET-4'])
  })

  test('change de vue sans traîner les filtres de la précédente', async ({ page }) => {
    await open(page, {}, {}, '/mes-tickets?reporter=me&watching=true')

    await tab(page, 'Créés par moi').click()

    await expect(page).not.toHaveURL(/watching=/)
    await expect(page).toHaveURL(/vue=created/)
  })

  test("trie : création par défaut, priorité à la demande, dans l'adresse", async ({ page }) => {
    await open(page)
    await expect(page.getByLabel('Trier par')).toHaveValue('created')
    await expect.poll(() => keys(page)).toEqual(['BET-1', 'ALP-3'])

    await page.getByLabel('Ordre').selectOption({ label: 'Croissant' })
    await expect(page).toHaveURL(/order=asc/)
    await expect.poll(() => keys(page)).toEqual(['ALP-3', 'BET-1'])

    await page.getByLabel('Trier par').selectOption({ label: 'Priorité' })
    await expect(page).toHaveURL(/sort=priority/)
    await expect.poll(() => keys(page)).toEqual(['ALP-3', 'BET-1'])
  })

  test("plus de filtres : projet, priorité et échéances s'appliquent entre projets", async ({
    page,
  }) => {
    await open(page)
    await page.getByRole('button', { name: 'Plus de filtres' }).click()
    const dialog = page.getByRole('dialog', { name: 'Plus de filtres' })

    // Pas de filtres propres à un projet.
    await expect(dialog.getByText('Epic parent')).toHaveCount(0)
    await expect(dialog.getByText('Champs personnalisés')).toHaveCount(0)

    await dialog.getByRole('checkbox', { name: 'BET Application mobile' }).check()
    await expect(page).toHaveURL(new RegExp(`project=${PROJECT_IDS.beta}`))
    await expect.poll(() => keys(page)).toEqual(['BET-1'])
    await expect(
      page
        .getByRole('group', { name: 'Filtres actifs' })
        .getByText('Projet : BET Application mobile'),
    ).toBeVisible()
  })

  test('charge la suite avec le curseur', async ({ page }) => {
    const many = Array.from({ length: 70 }, (_, index) =>
      issue(PROJECT_IDS.alpha, `ALP-${index + 10}`, index + 10, `Ticket à moi ${index + 10}`, {
        assignee: PEOPLE.ada,
      }),
    )
    await open(page, { issues: many })

    await expect(table(page).getByRole('row')).toHaveCount(51)
    await expect(page.getByText('50 tickets affichés')).toBeVisible()
    await page.getByRole('button', { name: 'Charger plus' }).click()
    await expect(table(page).getByRole('row')).toHaveCount(72)
    await expect(page.getByRole('button', { name: 'Charger plus' })).toHaveCount(0)
  })

  test('ouvre le ticket au clic sur sa ligne', async ({ page }) => {
    await open(page)

    await table(page).getByRole('row', { name: /ALP-3/ }).click()

    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets/3$`))
  })

  test('états vides propres à chaque vue, puis « aucun résultat » filtré', async ({ page }) => {
    await open(page, { issues: [], otherIssues: [] })

    await expect(page.getByRole('heading', { name: 'Aucun ticket à traiter' })).toBeVisible()
    await tab(page, 'Créés par moi').click()
    await expect(page.getByRole('heading', { name: 'Aucun ticket à suivre' })).toBeVisible()
    await tab(page, 'Que je suis').click()
    await expect(page.getByRole('heading', { name: 'Aucun ticket suivi' })).toBeVisible()

    await page.getByLabel('Titre', { exact: true }).fill('rien')
    await expect(page.getByRole('heading', { name: 'Aucun résultat' })).toBeVisible()
    await page.getByRole('button', { name: 'Effacer les filtres' }).click()
    await expect(page.getByRole('heading', { name: 'Aucun ticket suivi' })).toBeVisible()
  })

  test("montre l'échec du chargement avec de quoi réessayer", async ({ page }) => {
    await installProjects(page)
    await installTicketsApi(page)
    await installFiltersApi(page)
    await page.route(
      (url: URL) => url.pathname === '/api/issues',
      (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    )
    await page.goto('/mes-tickets')

    await expect(page.getByRole('alert')).toContainText('Impossible de charger')
    await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible()
  })
})

test.describe('Mes tickets : filtres enregistrés', () => {
  const saved = (): FiltersApiState['filters'] => [
    savedFilter('1', 'Haute priorité partout', null, { priority: ['high'] }),
    savedFilter('2', 'Bugs critiques', PROJECT_IDS.alpha, { priority: ['highest'] }),
  ]

  test("liste ceux qui valent pour tous les projets et applique celui qu'on choisit", async ({
    page,
  }) => {
    await open(page, {}, { filters: saved() })

    await page.getByRole('button', { name: 'Filtres enregistrés' }).click()
    await expect(page.getByRole('menuitem', { name: /Bugs critiques/ })).toHaveCount(0)
    await page.getByRole('menuitem', { name: /Haute priorité partout/ }).click()

    await expect(page).toHaveURL(/priority=high/)
    await expect(page).toHaveURL(/vue=none/)
    // Sans avancement enregistré, tous les tickets restent visibles, terminés compris.
    await expect(page).toHaveURL(/category=todo&category=in_progress&category=done/)
    await expect.poll(() => keys(page)).toEqual(['BET-1', 'ALP-1'])
    await expect(page.getByRole('tab', { selected: true })).toHaveCount(0)
  })

  test('enregistre la vue et les filtres affichés, sans proposer de les partager', async ({
    page,
  }) => {
    const state = await open(page, {}, { filters: [] }, '/mes-tickets?priority=high')

    await page.getByRole('button', { name: 'Filtres enregistrés' }).click()
    await page.getByRole('menuitem', { name: 'Enregistrer ce filtre' }).click()
    const dialog = page.getByRole('dialog', { name: 'Enregistrer ce filtre' })
    await expect(dialog.getByRole('checkbox')).toHaveCount(0)
    await dialog.getByLabel('Nom du filtre').fill('Mes urgences')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(dialog).toHaveCount(0)
    expect(state.sent['POST /filters']).toEqual([
      {
        name: 'Mes urgences',
        projectId: null,
        query: {
          assignee: ['me'],
          category: ['todo', 'in_progress'],
          priority: ['high'],
          subtasks: true,
        },
        shared: false,
      },
    ])
  })
})
