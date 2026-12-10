import type { Locator, Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installFiltersApi, savedFilter } from '@tests/e2e/support/filtersApi'
import { DEFAULT_LAYOUT, installHomeLayoutApi } from '@tests/e2e/support/homeLayoutApi'
import { installOverviewApi } from '@tests/e2e/support/overviewApi'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

const DEFAULT_TITLES: string[] = [
  "Ce qui m'est assigné",
  'Activité de mes projets',
  'Mentions et assignations',
  'Suivis qui ont changé',
  'Sprints actifs',
  'Pages',
  'Consultés récemment',
]

const URGENT = savedFilter('1', 'Urgents', PROJECT_IDS.alpha, { priority: ['high'] })

const cardTitles = (page: Page): Locator =>
  page.locator('main section').getByRole('heading', { level: 2 })

/** Active un bouton au clavier seulement : le focus, puis Entrée. */
const press = async (page: Page, target: Locator): Promise<void> => {
  await target.focus()
  await page.keyboard.press('Enter')
}

const open = async (page: Page, filterNames: Record<string, string> = {}) => {
  await installTicketScreens(page)
  await installOverviewApi(page)
  await installFiltersApi(page, { filters: [URGENT] })

  return installHomeLayoutApi(page, filterNames)
}

test.describe('accueil configurable', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("sans disposition enregistrée, l'accueil est celui d'origine", async ({ page }) => {
    await installTicketScreens(page)
    // Le faux accueil d'origine ne porte ni disposition ni blocs ajoutés : l'écran doit rester le même.
    await installOverviewApi(page)
    await page.goto('/accueil')

    await expect(cardTitles(page)).toHaveText(DEFAULT_TITLES)
    await expect(page.getByRole('group', { name: /^Bloc / })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Personnaliser' })).toBeVisible()
  })

  test('se personnalise au clavier seul, enregistre la disposition et la garde au rechargement', async ({
    page,
  }) => {
    const state = await open(page)
    await page.goto('/accueil')

    await press(page, page.getByRole('button', { name: 'Personnaliser' }))
    const down = page.getByRole('button', { name: 'Descendre le bloc Suivis qui ont changé' })
    await press(page, down)
    await expect(down).toBeFocused()
    await expect(
      page.getByText('Bloc Suivis qui ont changé déplacé : colonne 2, position 3 sur 5.'),
    ).toBeAttached()
    await press(
      page,
      page.getByRole('button', { name: "Passer le bloc Pages dans l'autre colonne" }),
    )
    await expect(
      page.getByRole('button', { name: "Passer le bloc Pages dans l'autre colonne" }),
    ).toBeFocused()
    await press(page, page.getByRole('button', { name: 'Masquer le bloc Sprints actifs' }))
    await press(page, page.getByRole('button', { name: 'Ajouter un bloc' }))
    // Le menu ouvert, la flèche mène au premier choix ; selon le moment, il peut déjà avoir le focus.
    const deadlines = page.getByRole('menuitem', { name: 'Échéances' })
    await expect(deadlines).toBeVisible()
    const focused = (): Promise<boolean> =>
      deadlines.evaluate((node: Element): boolean => node === document.activeElement)
    await expect
      .poll(
        async (): Promise<boolean> =>
          (await focused()) || (await page.keyboard.press('ArrowDown'), focused()),
      )
      .toBe(true)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('group', { name: 'Bloc Échéances' })).toBeFocused()
    await snap(page, 'home-dash-edit-light')
    await press(page, page.getByRole('button', { name: 'Terminer' }))

    await expect(page.getByRole('button', { name: 'Personnaliser' })).toBeVisible()
    const saved = {
      v: 1,
      columns: [
        [{ type: 'due' }, { type: 'assigned' }, { type: 'activity' }, { type: 'pages' }],
        [{ type: 'notifications' }, { type: 'watched' }, { type: 'recents' }],
      ],
    }
    expect(state.sent).toEqual([{ layout: saved }])
    await page.reload()
    await expect(cardTitles(page)).toHaveText([
      'Échéances',
      "Ce qui m'est assigné",
      'Activité de mes projets',
      'Pages',
      'Mentions et assignations',
      'Suivis qui ont changé',
      'Consultés récemment',
    ])
    const due = page
      .locator('main section')
      .filter({ has: page.getByRole('heading', { name: 'Échéances' }) })
    await expect(due.getByText(/^En retard : /)).toBeVisible()
    await expect(due.getByRole('link', { name: 'Voir dans Mes tickets' })).toHaveAttribute(
      'href',
      /\/mes-tickets\?dueBefore=\d{4}-\d{2}-\d{2}&sort=dueDate&order=asc/,
    )
    await snap(page, 'home-dash-blocks-light')
  })

  test('« Annuler » abandonne les changements ; un échec garde le mode et le dit', async ({
    page,
  }) => {
    const state = await open(page)
    await page.goto('/accueil')

    await page.getByRole('button', { name: 'Personnaliser' }).click()
    await page.getByRole('button', { name: "Masquer le bloc Ce qui m'est assigné" }).click()
    await page.getByRole('button', { name: 'Annuler' }).click()
    await expect(cardTitles(page)).toHaveText(DEFAULT_TITLES)
    expect(state.sent).toEqual([])

    state.failNext = true
    await page.getByRole('button', { name: 'Personnaliser' }).click()
    await page.getByRole('button', { name: 'Masquer le bloc Pages' }).click()
    await page.getByRole('button', { name: 'Terminer' }).click()
    await expect(page.getByText(/La disposition n'a pas pu être enregistrée/)).toBeVisible()
    await expect(page.getByRole('group', { name: 'Bloc Pages' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Terminer' }).click()
    await expect(page.getByRole('button', { name: 'Personnaliser' })).toBeVisible()
    expect(state.sent).toHaveLength(2)
  })

  test('« Rétablir la disposition par défaut » enregistre une disposition nulle', async ({
    page,
  }) => {
    const state = await open(page)
    state.layout = { v: 1, columns: [[{ type: 'recents' }], [{ type: 'assigned' }]] }
    await page.goto('/accueil')
    await expect(cardTitles(page)).toHaveText(['Consultés récemment', "Ce qui m'est assigné"])

    await page.getByRole('button', { name: 'Personnaliser' }).click()
    await page.getByRole('button', { name: 'Rétablir la disposition par défaut' }).click()
    await page.getByRole('button', { name: 'Terminer' }).click()

    await expect(cardTitles(page)).toHaveText(DEFAULT_TITLES)
    expect(state.sent).toEqual([{ layout: null }])
    expect(state.layout).toBeNull()
  })

  test('à la souris, un bloc glissé par sa poignée prend le rang du bloc sur lequel il tombe', async ({
    page,
  }) => {
    const state = await open(page)
    await page.goto('/accueil')
    await page.getByRole('button', { name: 'Personnaliser' }).click()

    const handle = page
      .getByRole('group', { name: 'Bloc Mentions et assignations' })
      .locator('[aria-hidden="true"]')
      .first()
    const target = page.getByRole('group', { name: "Bloc Ce qui m'est assigné" })
    const from = await handle.boundingBox()
    const to = await target.boundingBox()
    await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2)
    await page.mouse.down()
    await page.mouse.move(from!.x - 20, from!.y + 10, { steps: 5 })
    await page.mouse.move(to!.x + to!.width / 2, to!.y + 40, { steps: 15 })
    await page.mouse.up()

    await expect(
      page.getByText(/Bloc Mentions et assignations déplacé : colonne 1, position 1 sur 3/),
    ).toBeAttached()
    // Le glisser-déposer écarte tout clic dans les 50 ms qui suivent un dépôt : la personne clique bien après.
    await page.waitForTimeout(100)
    await page.getByRole('button', { name: 'Terminer' }).click()
    await expect(page.getByRole('button', { name: 'Personnaliser' })).toBeVisible()
    expect(state.sent).toEqual([
      {
        layout: {
          v: 1,
          columns: [
            [{ type: 'notifications' }, ...DEFAULT_LAYOUT.columns[0]],
            DEFAULT_LAYOUT.columns[1].slice(1),
          ],
        },
      },
    ])
  })

  test('ajoute un filtre enregistré choisi dans « Ajouter un bloc »', async ({ page }) => {
    const state = await open(page, { [URGENT.id]: URGENT.name })
    await page.goto('/accueil')

    await page.getByRole('button', { name: 'Personnaliser' }).click()
    await page.getByRole('button', { name: 'Ajouter un bloc' }).click()
    await page.getByRole('menuitem', { name: 'Urgents' }).click()
    await expect(page.getByRole('group', { name: 'Bloc Urgents' })).toContainText(
      "Le contenu s'affiche après l'enregistrement.",
    )
    await page.getByRole('button', { name: 'Terminer' }).click()
    await expect(page.getByRole('button', { name: 'Personnaliser' })).toBeVisible()

    expect(state.sent).toEqual([
      {
        layout: {
          v: 1,
          columns: [
            [{ type: 'filter', filterId: URGENT.id }, ...DEFAULT_LAYOUT.columns[0]],
            DEFAULT_LAYOUT.columns[1],
          ],
        },
      },
    ])
    const block = page
      .locator('main section')
      .filter({ has: page.getByRole('heading', { name: 'Urgents' }) })
    await expect(block.getByRole('link', { name: 'ALP-8' })).toBeVisible()
    await expect(block).toContainText('6')
    await expect(
      block.getByRole('link', { name: 'Voir toute la liste « Urgents »' }),
    ).toHaveAttribute('href', `/projets/${PROJECT_IDS.alpha}/tickets?priority=high`)
  })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`accueil configurable, thème ${colorScheme}`, () => {
    test.use({ viewport: { width: 1280, height: 900 }, colorScheme })

    test('le mode personnaliser se lit dans le thème', async ({ page }) => {
      await open(page)
      await page.goto('/accueil')
      await page.getByRole('button', { name: 'Personnaliser' }).click()
      await expect(page.getByRole('group', { name: "Bloc Ce qui m'est assigné" })).toBeVisible()

      await snap(page, `home-dash-edit-${colorScheme}`)
    })
  })

  test.describe(`accueil configurable sur un téléphone, thème ${colorScheme}`, () => {
    test.use({ viewport: { width: 360, height: 800 }, colorScheme })

    test("une colonne : l'ordre suit la première colonne puis la seconde, sans débordement", async ({
      page,
    }) => {
      const state = await open(page)
      await page.goto('/accueil')
      await page.getByRole('button', { name: 'Personnaliser' }).click()

      await expect(page.getByRole('button', { name: /dans l'autre colonne/ })).toHaveCount(0)
      const down = page.getByRole('button', { name: 'Descendre le bloc Activité de mes projets' })
      await down.click()
      await expect(
        page.getByText('Bloc Activité de mes projets déplacé : position 3 sur 7.'),
      ).toBeAttached()
      const overflow: number = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
      await snap(page, `home-dash-phone-${colorScheme}`)
      await page.getByRole('button', { name: 'Terminer' }).click()
      await expect(page.getByRole('button', { name: 'Personnaliser' })).toBeVisible()

      expect(state.sent).toEqual([
        {
          layout: {
            v: 1,
            columns: [
              [{ type: 'assigned' }],
              [
                { type: 'notifications' },
                { type: 'activity' },
                ...DEFAULT_LAYOUT.columns[1].slice(1),
              ],
            ],
          },
        },
      ])
    })
  })
}
