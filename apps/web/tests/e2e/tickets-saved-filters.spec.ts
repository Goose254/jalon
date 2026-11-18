import { type Page } from '@playwright/test'

import { installFiltersApi, savedFilter, type FiltersApiState } from '@tests/e2e/support/filtersApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens, WORKER_PERMISSIONS } from '@tests/e2e/support/ticketsApi'
import { PEOPLE } from '@tests/e2e/support/ticketsData'

const LIST = `/projets/${PROJECT_IDS.alpha}/tickets`

const table = (page: Page) => page.getByRole('table', { name: 'Tickets du projet' })

const seeded = (): FiltersApiState['filters'] => [
  savedFilter('1', 'Bugs critiques', PROJECT_IDS.alpha, { priority: ['highest'] }),
  savedFilter(
    '2',
    'Sprint courant',
    PROJECT_IDS.alpha,
    { label: ['ux'] },
    {
      shared: true,
      mine: false,
      owner: PEOPLE.sam,
    },
  ),
  savedFilter('3', 'Mes tickets en cours', null, { assignee: ['me'] }),
]

const open = async (
  page: Page,
  over: Partial<FiltersApiState> = {},
  permissions: string[] = WORKER_PERMISSIONS,
  path: string = LIST,
): Promise<FiltersApiState> => {
  await installTicketScreens(page, permissions)
  const state = await installFiltersApi(page, { filters: seeded(), ...over })
  await page.goto(path)
  await expect(page.getByRole('search', { name: 'Filtrer les tickets' })).toBeVisible()

  return state
}

const menu = (page: Page) => page.getByRole('button', { name: 'Filtres enregistrés' })

test.describe('filtres enregistrés : appliquer', () => {
  test("liste les filtres du projet, les miens et les partagés, et applique celui qu'on choisit", async ({
    page,
  }) => {
    await open(page)
    await menu(page).click()

    await expect(page.getByText('Mes filtres', { exact: true })).toBeVisible()
    await expect(page.getByText('Partagés avec le projet')).toBeVisible()
    await expect(page.getByRole('menuitem', { name: /Sprint courant/ })).toContainText('Sam Durand')
    // Un filtre sur tous les projets n'a pas sa place dans la liste d'un projet.
    await expect(page.getByRole('menuitem', { name: /Mes tickets en cours/ })).toHaveCount(0)

    await page.getByRole('menuitem', { name: /Bugs critiques/ }).click()

    await expect(page).toHaveURL(/priority=highest/)
    await expect(table(page).getByRole('row')).toHaveCount(2)
    await expect(table(page)).toContainText('ALP-4')
    await expect(
      page.getByRole('group', { name: 'Filtres actifs' }).getByText('Priorité : Très haute'),
    ).toBeVisible()
  })

  test('appliquer un autre filtre remplace les filtres précédents', async ({ page }) => {
    await open(page, {}, WORKER_PERMISSIONS, `${LIST}?priority=low&q=documentation`)

    await menu(page).click()
    await page.getByRole('menuitem', { name: /Sprint courant/ }).click()

    await expect(page).toHaveURL(/label=ux/)
    await expect(page).not.toHaveURL(/priority=/)
    await expect(page).not.toHaveURL(/q=/)
  })

  test('sans filtre enregistré, le menu le dit et « Enregistrer » reste hors de portée sans filtre posé', async ({
    page,
  }) => {
    await open(page, { filters: [] })
    await menu(page).click()

    await expect(page.getByRole('menuitem', { name: 'Aucun filtre enregistré.' })).toBeDisabled()
    await expect(page.getByRole('menuitem', { name: 'Enregistrer ce filtre' })).toBeDisabled()
    await expect(page.getByRole('menuitem', { name: 'Gérer les filtres' })).toHaveCount(0)
  })
})

test.describe('filtres enregistrés : enregistrer', () => {
  test('enregistre les filtres affichés, partagés avec le projet', async ({ page }) => {
    const state = await open(page, {}, WORKER_PERMISSIONS, `${LIST}?priority=high&label=ux`)

    await menu(page).click()
    await page.getByRole('menuitem', { name: 'Enregistrer ce filtre' }).click()
    const dialog = page.getByRole('dialog', { name: 'Enregistrer ce filtre' })
    await dialog.getByLabel('Nom du filtre').fill('Haute priorité UX')
    await dialog.getByRole('checkbox', { name: /Partager avec le projet/ }).check()
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(dialog).toHaveCount(0)
    expect(state.sent['POST /filters']).toEqual([
      {
        name: 'Haute priorité UX',
        projectId: PROJECT_IDS.alpha,
        query: { priority: ['high'], label: ['ux'] },
        shared: true,
      },
    ])
    await menu(page).click()
    await expect(page.getByRole('menuitem', { name: /Haute priorité UX/ })).toBeVisible()
  })

  test("« partager avec le projet » n'est proposé qu'avec le droit de gérer les réglages", async ({
    page,
  }) => {
    await open(
      page,
      {},
      WORKER_PERMISSIONS.filter((key) => key !== 'project.settings.manage'),
      `${LIST}?priority=high`,
    )

    await menu(page).click()
    await page.getByRole('menuitem', { name: 'Enregistrer ce filtre' }).click()

    await expect(page.getByRole('dialog', { name: 'Enregistrer ce filtre' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /Partager avec le projet/ })).toHaveCount(0)
  })

  test('le nom est obligatoire', async ({ page }) => {
    const state = await open(page, {}, WORKER_PERMISSIONS, `${LIST}?priority=high`)

    await menu(page).click()
    await page.getByRole('menuitem', { name: 'Enregistrer ce filtre' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('Le nom est obligatoire.')).toBeVisible()
    expect(state.sent['POST /filters']).toBeUndefined()
  })

  test('explique la limite de filtres atteinte', async ({ page }) => {
    await open(page, { limitNext: true }, WORKER_PERMISSIONS, `${LIST}?priority=high`)

    await menu(page).click()
    await page.getByRole('menuitem', { name: 'Enregistrer ce filtre' }).click()
    const dialog = page.getByRole('dialog', { name: 'Enregistrer ce filtre' })
    await dialog.getByLabel('Nom du filtre').fill('Un de trop')
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(dialog.getByRole('alert')).toContainText('nombre maximal de filtres enregistrés')
  })

  test('explique un refus de partage', async ({ page }) => {
    await open(page, { forbidShare: true }, WORKER_PERMISSIONS, `${LIST}?priority=high`)

    await menu(page).click()
    await page.getByRole('menuitem', { name: 'Enregistrer ce filtre' }).click()
    const dialog = page.getByRole('dialog', { name: 'Enregistrer ce filtre' })
    await dialog.getByLabel('Nom du filtre').fill('Partagé')
    await dialog.getByRole('checkbox', { name: /Partager avec le projet/ }).check()
    await dialog.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(dialog.getByRole('alert')).toContainText("Vous n'avez pas le droit de faire cela")
  })
})

test.describe('filtres enregistrés : gérer', () => {
  const manage = async (page: Page) => {
    await menu(page).click()
    await page.getByRole('menuitem', { name: 'Gérer les filtres' }).click()

    return page.getByRole('dialog', { name: 'Filtres enregistrés' })
  }

  test('renomme un filtre', async ({ page }) => {
    const state = await open(page)
    const dialog = await manage(page)

    await dialog.getByRole('button', { name: 'Renommer le filtre Bugs critiques' }).click()
    await dialog.getByLabel('Nouveau nom').fill('Urgences')
    await dialog.getByRole('button', { name: 'Enregistrer le nom' }).click()

    await expect(dialog.getByText('Filtre renommé.')).toBeVisible()
    await expect(dialog.getByText('Urgences', { exact: true })).toBeVisible()
    expect(state.sent[`PATCH /filters/${seeded()[0]!.id}`]).toEqual([{ name: 'Urgences' }])
  })

  test('met un filtre à jour avec les filtres actuels', async ({ page }) => {
    const state = await open(page, {}, WORKER_PERMISSIONS, `${LIST}?priority=low`)
    const dialog = await manage(page)

    await dialog
      .getByRole('button', {
        name: 'Mettre à jour le filtre Bugs critiques avec les filtres actuels',
      })
      .click()

    await expect(dialog.getByText('Filtre mis à jour.')).toBeVisible()
    expect(state.sent[`PATCH /filters/${seeded()[0]!.id}`]).toEqual([
      { query: { priority: ['low'] } },
    ])
  })

  test('supprime un filtre après confirmation', async ({ page }) => {
    const state = await open(page)
    const dialog = await manage(page)

    await dialog.getByRole('button', { name: 'Supprimer le filtre Bugs critiques' }).click()
    await expect(dialog.getByRole('alert')).toContainText('Supprimer le filtre Bugs critiques ?')
    await dialog.getByRole('button', { name: 'Supprimer définitivement' }).click()

    await expect(dialog.getByText('Bugs critiques')).toHaveCount(0)
    expect(state.filters.map((filter) => filter.name)).not.toContain('Bugs critiques')
  })

  test('annuler la suppression garde le filtre', async ({ page }) => {
    const state = await open(page)
    const dialog = await manage(page)

    await dialog.getByRole('button', { name: 'Supprimer le filtre Bugs critiques' }).click()
    await dialog.getByRole('button', { name: 'Annuler' }).click()

    await expect(dialog.getByText('Bugs critiques')).toBeVisible()
    expect(state.filters).toHaveLength(3)
  })

  test("un filtre partagé par une autre personne ne se modifie qu'avec le droit de gérer le projet", async ({
    page,
  }) => {
    await open(
      page,
      { canManage: false },
      WORKER_PERMISSIONS.filter((key) => key !== 'project.settings.manage'),
    )
    const dialog = await manage(page)

    await expect(dialog.getByText('Partagé par Sam Durand')).toBeVisible()
    await expect(dialog.getByRole('button', { name: /Sprint courant/ })).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: /Bugs critiques/ })).toHaveCount(3)
  })

  test('une personne qui gère le projet peut renommer et supprimer un filtre partagé', async ({
    page,
  }) => {
    await open(page)
    const dialog = await manage(page)

    await expect(
      dialog.getByRole('button', { name: 'Renommer le filtre Sprint courant' }),
    ).toBeVisible()
    await expect(
      dialog.getByRole('button', { name: 'Supprimer le filtre Sprint courant' }),
    ).toBeVisible()
  })

  test('un filtre déjà supprimé ailleurs disparaît de la liste au lieu de rester', async ({
    page,
  }) => {
    const state = await open(page)
    const dialog = await manage(page)
    state.filters = state.filters.filter((filter) => filter.name !== 'Bugs critiques')

    await dialog.getByRole('button', { name: 'Supprimer le filtre Bugs critiques' }).click()
    await dialog.getByRole('button', { name: 'Supprimer définitivement' }).click()

    await expect(dialog.getByText('Bugs critiques')).toHaveCount(0)
    await expect(dialog.getByText('Sprint courant')).toBeVisible()
  })
})
