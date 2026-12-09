import { type Locator, type Page } from '@playwright/test'

import { snap } from '@tests/e2e/support/evidence'
import { installSpacesApi, type SpacesApiState } from '@tests/e2e/support/spacesApi'
import { SEED_PAGES, SPACE_IDS, page as mockPage } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const FOLDER: string = '60000000-0000-4000-8000-0000000000f1'
const CREATE: string = `POST /spaces/${SPACE_IDS.wiki}/pages`

const tree = (page: Page): Locator => page.getByRole('navigation', { name: 'Arbre des pages' })
const dialog = (page: Page): Locator => page.getByRole('dialog')
const picker = (page: Page): Locator => page.getByLabel('Fichiers Markdown à importer')

const md = (name: string, text: string): { name: string; mimeType: string; buffer: Buffer } => ({
  name,
  mimeType: 'text/markdown',
  buffer: Buffer.from(text, 'utf8'),
})

const withFolder = (page: Page): Promise<SpacesApiState> =>
  installSpacesApi(page, {
    pages: [...SEED_PAGES(), mockPage(FOLDER, SPACE_IDS.wiki, 'Classeur', 'd', { kind: 'folder' })],
  })

/** Capture la boîte une fois son entrée animée terminée. */
const shoot = async (page: Page, name: string): Promise<void> => {
  await page.waitForTimeout(400)
  await snap(page, name)
}

/** Vrai quand rien ne dépasse la largeur de la fenêtre. */
const fitsWidth = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

test.describe('import de fichiers Markdown', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("importe deux fichiers dans un dossier depuis l'arbre et ouvre la première page", async ({
    page,
  }) => {
    const state = await withFolder(page)
    await page.goto('/espaces/WIKI')
    await tree(page).getByRole('button', { name: 'Actions sur Classeur' }).click()
    await page.getByRole('menuitem', { name: 'Importer ici' }).click()
    await expect(dialog(page)).toContainText('Importer dans Classeur')

    await picker(page).setInputFiles([
      md('installation.md', '---\ntitle: Installer le poste\n---\n# Ignoré\n\nÉtapes'),
      md('notes-de-version.markdown', 'Sans titre en tête'),
    ])
    const second: Locator = dialog(page).getByLabel(
      'Titre de la page tirée de notes-de-version.markdown',
    )
    await expect(dialog(page).getByLabel('Titre de la page tirée de installation.md')).toHaveValue(
      'Installer le poste',
    )
    await expect(second).toHaveValue('notes-de-version')
    await second.fill('Notes de version')
    await shoot(page, 'md-import-list-light')
    await dialog(page).getByRole('button', { name: 'Importer 2 fichiers' }).click()

    await expect(dialog(page).getByText('2 pages importées.')).toBeVisible()
    expect(state.sent[CREATE]).toEqual([
      {
        title: 'Installer le poste',
        parentId: FOLDER,
        markdown: '---\ntitle: Installer le poste\n---\n# Ignoré\n\nÉtapes',
      },
      { title: 'Notes de version', parentId: FOLDER, markdown: 'Sans titre en tête' },
    ])
    await shoot(page, 'md-import-done-light')
    await dialog(page).getByRole('button', { name: 'Ouvrir la première page' }).click()

    const first = state.pages.find((one) => one.title === 'Installer le poste')!
    await expect(page).toHaveURL(new RegExp(`/espaces/WIKI/pages/${first.id}$`))
    await expect(tree(page).getByRole('link', { name: 'Installer le poste' })).toBeVisible()
    await expect(tree(page).getByRole('link', { name: 'Notes de version' })).toBeVisible()
  })

  test("signale un fichier refusé avant l'envoi et un refus du serveur", async ({ page }) => {
    const state = await withFolder(page)
    state.fail[CREATE] = { status: 400 }
    await page.goto('/espaces/WIKI')
    await page.getByRole('button', { name: 'Importer du Markdown' }).first().click()

    await picker(page).setInputFiles([
      md('schema.png', 'PNG'),
      md('refusee.md', '# Refusée'),
      md('acceptee.md', '# Acceptée'),
    ])
    await expect(
      dialog(page).getByText('Seuls les fichiers .md, .markdown et .txt sont importés.'),
    ).toBeVisible()
    await dialog(page).getByRole('button', { name: 'Importer 2 fichiers' }).click()

    await expect(dialog(page).getByText('1 page importée. 1 fichier refusé.')).toBeVisible()
    await expect(dialog(page).getByText(/n'a pas pu être converti/)).toBeVisible()
    expect(state.sent[CREATE]).toHaveLength(2)
    await shoot(page, 'md-import-refused-light')
  })

  test('le champ de fichiers est nommé et atteint au clavier', async ({ page }) => {
    await withFolder(page)
    await page.goto('/espaces/WIKI')
    await page.getByRole('button', { name: 'Importer du Markdown' }).first().click()
    await expect(dialog(page)).toBeVisible()

    let reached: boolean = false
    for (let step = 0; step < 6 && !reached; step += 1) {
      reached = await picker(page).evaluate((node: Element) => node === document.activeElement)
      if (!reached) {
        await page.keyboard.press('Tab')
      }
    }

    expect(reached).toBe(true)
    await expect(picker(page)).toHaveAttribute('type', 'file')
    await expect(picker(page)).toHaveAttribute('accept', '.md,.markdown,.txt')
  })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`import sur un téléphone, thème ${colorScheme}`, () => {
    test.use({ viewport: { width: 360, height: 800 }, colorScheme })

    test('la boîte tient dans la largeur, liste comprise', async ({ page }) => {
      await withFolder(page)
      await page.goto('/espaces/WIKI')
      await page.getByRole('button', { name: 'Importer du Markdown' }).first().click()
      await picker(page).setInputFiles([
        md('un-nom-de-fichier-vraiment-tres-long-pour-un-telephone.md', '# Un titre assez long'),
        md('image.png', 'PNG'),
      ])
      await expect(dialog(page).getByText('Seuls les fichiers')).toBeVisible()

      expect(await fitsWidth(page)).toBe(true)
      const box = (await dialog(page).boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360.5)
      await shoot(page, `md-import-phone-${colorScheme}`)
    })
  })
}
