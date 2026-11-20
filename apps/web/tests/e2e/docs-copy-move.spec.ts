import { type Locator, type Page } from '@playwright/test'

import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import {
  PAGE_IDS,
  SEED_PAGES,
  SEED_SPACES,
  SPACE_IDS,
  page as mockPage,
  space as mockSpace,
} from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const LAB = '50000000-0000-4000-8000-0000000000b1'
const FOLDER = '60000000-0000-4000-8000-0000000000b1'
const bar = (page: Page): Locator => page.locator('header[class*="slimBar"]')
const menu = (page: Page) => bar(page).getByRole('button', { name: 'Actions sur la page' })

test.describe('documents : copie, déplacement entre espaces, tri', () => {
  test("dupliquer une page ouvre la copie à côté de l'original", async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.start}`)

    await menu(page).click()
    await page.getByRole('menuitem', { name: 'Dupliquer' }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Copie de Démarrage' })).toBeVisible()
    expect(state.pages.filter((p) => p.title === 'Copie de Démarrage')).toHaveLength(1)
    expect(state.pages.find((p) => p.title === 'Copie de Démarrage')?.parentId).toBe(PAGE_IDS.home)
  })

  test("« Déplacer » propose les espaces où l'on peut créer et ouvre la page dans le nouvel espace", async ({
    page,
  }) => {
    const state = await installSpacesApi(page, {
      spaces: [...SEED_SPACES(), mockSpace(LAB, 'LAB', 'Laboratoire')],
    })
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.start}`)

    await menu(page).click()
    await page.getByRole('menuitem', { name: 'Déplacer' }).click()
    const dialog = page.getByRole('dialog', { name: /Déplacer Démarrage/ })
    const spaces = dialog.getByLabel('Espace de destination')
    await expect(spaces.getByRole('option')).toHaveText([
      'Guide interne (WIKI)',
      'Refonte du portail (ALP)',
      'Laboratoire (LAB)',
    ])
    await spaces.selectOption({ label: 'Laboratoire (LAB)' })
    await expect(dialog.getByLabel('Nouveau parent')).toHaveValue('root')
    await dialog.getByRole('button', { name: 'Déplacer', exact: true }).click()

    await expect(page).toHaveURL(new RegExp(`/espaces/LAB/pages/${PAGE_IDS.start}$`))
    expect(state.sent[`POST /pages/${PAGE_IDS.start}/move`]?.[0]).toMatchObject({
      parentId: null,
      spaceId: LAB,
    })
    // Le sous-arbre suit la page.
    expect(state.pages.find((p) => p.id === PAGE_IDS.install)?.spaceId).toBe(LAB)
  })

  test("la liste d'un dossier se trie par titre, dans les deux sens", async ({ page }) => {
    await installSpacesApi(page, {
      pages: [
        ...SEED_PAGES(),
        mockPage(FOLDER, SPACE_IDS.wiki, 'Ressources', 'c', { kind: 'folder' }),
        mockPage('60000000-0000-4000-8000-0000000000b2', SPACE_IDS.wiki, 'Beta', 'a', {
          parentId: FOLDER,
        }),
        mockPage('60000000-0000-4000-8000-0000000000b3', SPACE_IDS.wiki, 'Alpha', 'b', {
          parentId: FOLDER,
        }),
        mockPage('60000000-0000-4000-8000-0000000000b4', SPACE_IDS.wiki, 'Gamma', 'c', {
          parentId: FOLDER,
        }),
      ],
    })
    await page.goto(`/espaces/WIKI/pages/${FOLDER}`)
    const titles = page.getByRole('table', { name: 'Contenu du dossier' }).getByRole('link')

    await expect(titles).toHaveText(['Beta', 'Alpha', 'Gamma'])
    await page.getByLabel('Trier par').selectOption({ label: 'Titre (A à Z)' })
    await expect(titles).toHaveText(['Alpha', 'Beta', 'Gamma'])
    await page.getByLabel('Trier par').selectOption({ label: 'Titre (Z à A)' })
    await expect(titles).toHaveText(['Gamma', 'Beta', 'Alpha'])
    await page.getByLabel('Trier par').selectOption({ label: "Ordre de l'arbre" })
    await expect(titles).toHaveText(['Beta', 'Alpha', 'Gamma'])
  })
})
