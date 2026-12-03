import { type Locator, type Page } from '@playwright/test'

import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS, SEED_PAGES, SPACE_IDS, page as mockPage } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const FOLDER = '60000000-0000-4000-8000-0000000000c1'
const withFolder = () => [
  ...SEED_PAGES(),
  mockPage(FOLDER, SPACE_IDS.wiki, 'Ressources', 'c', { kind: 'folder' }),
]
const tree = (page: Page): Locator => page.getByRole('tree').first()
/** La ligne d'une page ; la plus profonde quand le titre se retrouve dans une branche ouverte. */
const rowOf = (page: Page, title: string): Locator =>
  tree(page)
    .getByRole('treeitem')
    .filter({ has: page.getByText(title, { exact: true }) })
    .last()
    .locator(':scope > div')
    .first()
const MOVE = (id: string): string => `POST /pages/${id}/move`

/** Tient une ligne avec la souris et l'amène à `fraction` de la hauteur d'une autre, sans relâcher. */
const hold = async (page: Page, from: Locator, to: Locator, fraction: number): Promise<void> => {
  const a = (await from.boundingBox())!
  await page.mouse.move(a.x + 60, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + 66, a.y + a.height / 2 + 8, { steps: 3 })
  const b = (await to.boundingBox())!
  await page.mouse.move(b.x + 60, b.y + b.height * fraction, { steps: 10 })
}

test.describe("documents : glisser-déposer de l'arbre au pointeur", () => {
  // Les lignes de l'arbre ont la hauteur des entrées de la navigation : la fenêtre montre tout l'arbre d'essai.
  test.use({ viewport: { width: 1280, height: 900 } })

  test('un clic, même avec un léger tremblement, ouvre la page au lieu de la glisser', async ({
    page,
  }) => {
    const state = await installSpacesApi(page, { pages: withFolder() })
    await page.goto('/espaces/WIKI')

    const box = (await rowOf(page, 'Glossaire').boundingBox())!
    await page.mouse.move(box.x + 60, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + 63, box.y + box.height / 2 + 2)
    await page.mouse.up()

    await expect(page).toHaveURL(new RegExp(`/pages/${PAGE_IDS.glossary}$`))
    expect(state.sent[MOVE(PAGE_IDS.glossary)]).toBeUndefined()
  })

  test('déposer sur un dossier met la page dedans, sans sélectionner de texte', async ({
    page,
  }) => {
    const state = await installSpacesApi(page, { pages: withFolder() })
    await page.goto('/espaces/WIKI')

    await hold(page, rowOf(page, 'Glossaire'), rowOf(page, 'Ressources'), 0.5)
    await expect(rowOf(page, 'Ressources')).toHaveAttribute('data-drop', 'inside')
    expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('')
    await page.mouse.up()

    await expect
      .poll(() => state.sent[MOVE(PAGE_IDS.glossary)]?.[0])
      .toEqual({
        parentId: FOLDER,
        at: 'bottom',
      })
  })

  test("entre deux lignes, le trait d'insertion se montre et le dépôt place la page après", async ({
    page,
  }) => {
    const state = await installSpacesApi(page, { pages: withFolder() })
    await page.goto('/espaces/WIKI')

    await hold(page, rowOf(page, 'Accueil'), rowOf(page, 'Ressources'), 0.95)
    await expect(rowOf(page, 'Ressources')).toHaveAttribute('data-drop', 'after')
    await page.mouse.up()

    await expect
      .poll(() => state.sent[MOVE(PAGE_IDS.home)]?.[0])
      .toEqual({
        parentId: null,
        after: FOLDER,
      })
  })

  test("Échap annule le glisser : rien n'est envoyé", async ({ page }) => {
    const state = await installSpacesApi(page, { pages: withFolder() })
    await page.goto('/espaces/WIKI')

    await hold(page, rowOf(page, 'Glossaire'), rowOf(page, 'Ressources'), 0.5)
    await page.keyboard.press('Escape')
    await page.mouse.up()

    await expect(rowOf(page, 'Ressources')).not.toHaveAttribute('data-drop', /.+/)
    expect(state.sent[MOVE(PAGE_IDS.glossary)]).toBeUndefined()
  })

  test('sur une de ses descendantes, le dépôt est refusé à la vue et rien ne part', async ({
    page,
  }) => {
    const state = await installSpacesApi(page, { pages: withFolder() })
    await page.goto('/espaces/WIKI')
    await tree(page).getByRole('button', { name: 'Déplier Accueil' }).click()

    await hold(page, rowOf(page, 'Accueil'), rowOf(page, 'Démarrage'), 0.5)
    await expect(rowOf(page, 'Démarrage')).toHaveAttribute('data-drop', 'refused')
    await page.mouse.up()

    expect(state.sent[MOVE(PAGE_IDS.home)]).toBeUndefined()
  })
})
