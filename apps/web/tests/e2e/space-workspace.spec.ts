import { type Locator, type Page } from '@playwright/test'

import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS, SPACE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const tree = (page: Page): Locator => page.getByRole('navigation', { name: 'Arbre des pages' })

test.describe("l'espace : l'arbre et la page", () => {
  test("l'arbre se déplie, marque la page courante et montre les verrous", async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)

    // Le chemin de la page ouverte est déplié d'emblée.
    await expect(tree(page).getByRole('link', { name: 'Installation' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(tree(page).getByRole('link', { name: 'Démarrage' })).toBeVisible()
    await expect(tree(page).getByRole('link', { name: 'Procédures' })).toBeVisible()
    await expect(
      tree(page).getByRole('img', { name: 'Page dont la lecture est restreinte' }),
    ).toHaveCount(1)
    await expect(
      tree(page).getByRole('img', { name: 'Page dont la modification est restreinte' }),
    ).toHaveCount(1)

    await tree(page).getByRole('button', { name: 'Replier Accueil' }).click()
    await expect(tree(page).getByRole('link', { name: 'Démarrage' })).toHaveCount(0)
    await tree(page).getByRole('button', { name: 'Déplier Accueil' }).click()
    await expect(tree(page).getByRole('link', { name: 'Démarrage' })).toBeVisible()
  })

  test('une page ouvre son titre, son chemin et sa dernière modification', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)

    await expect(page.getByRole('heading', { level: 1, name: 'Installation' })).toBeVisible()
    const path = page.getByRole('navigation', { name: 'Chemin de la page' })
    await expect(path.getByRole('link', { name: 'Guide interne' })).toBeVisible()
    await expect(path.getByRole('link', { name: 'Accueil' })).toBeVisible()
    await expect(path.getByRole('link', { name: 'Démarrage' })).toBeVisible()
    await expect(page.getByText(/Dernière modification par Ada Admin/)).toBeVisible()
    await expect(page.getByRole('navigation', { name: "Fil d'Ariane" })).toContainText(
      'Installation',
    )
    await expect(page).toHaveTitle(/Installation/)
  })

  test('« Nouvelle page » crée à la racine et ouvre la page ; sous une page, par son menu', async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    await page.goto('/espaces/WIKI')

    await page.getByRole('button', { name: 'Nouvelle page' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouvelle page' })
    await dialog.getByRole('button', { name: 'Créer la page' }).click()
    await expect(dialog.getByText('Donnez un titre à la page.')).toBeVisible()
    await dialog.getByLabel('Titre de la page').fill('Charte')
    await dialog.getByRole('button', { name: 'Créer la page' }).click()
    await expect(page).toHaveURL(/\/espaces\/WIKI\/pages\//)
    // La page créée s'ouvre sur son titre, le focus dedans ; Échap le referme.
    await expect(page.getByLabel('Titre de la page')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { level: 1, name: 'Charte' })).toBeVisible()
    expect(state.sent['POST /spaces/' + SPACE_IDS.wiki + '/pages']?.[0]).toMatchObject({
      title: 'Charte',
      parentId: null,
    })

    await tree(page).getByRole('button', { name: 'Actions sur Glossaire' }).click()
    await page.getByRole('menuitem', { name: 'Nouvelle sous-page' }).click()
    await expect(
      page.getByRole('dialog', { name: 'Nouvelle sous-page de Glossaire' }),
    ).toBeVisible()
  })

  test("« Déplacer » change le parent ; monter et descendre déplacent d'un cran", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.home}`)

    await tree(page).getByRole('button', { name: 'Actions sur Glossaire' }).click()
    await page.getByRole('menuitem', { name: 'Monter' }).click()
    await expect
      .poll(() => state.sent[`POST /pages/${PAGE_IDS.glossary}/move`]?.length ?? 0)
      .toBe(1)
    expect(state.sent[`POST /pages/${PAGE_IDS.glossary}/move`]?.[0]).toMatchObject({
      parentId: null,
      before: PAGE_IDS.home,
    })

    await tree(page).getByRole('button', { name: 'Actions sur Glossaire' }).click()
    await page.getByRole('menuitem', { name: 'Déplacer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Déplacer Glossaire' })
    await dialog.getByLabel('Nouveau parent').selectOption({ label: 'Accueil / Démarrage' })
    await dialog.getByLabel('Place parmi ses sœurs').selectOption('top')
    await dialog.getByRole('button', { name: 'Déplacer' }).click()
    await expect
      .poll(() => state.sent[`POST /pages/${PAGE_IDS.glossary}/move`]?.length ?? 0)
      .toBe(2)
    expect(state.sent[`POST /pages/${PAGE_IDS.glossary}/move`]?.[1]).toMatchObject({
      parentId: PAGE_IDS.start,
      at: 'top',
    })
  })

  test("un déplacement qui lèverait une restriction héritée demande confirmation et repart avec l'accord", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.procedures}`)

    await tree(page).getByRole('button', { name: 'Actions sur Procédures' }).click()
    await page.getByRole('menuitem', { name: 'Déplacer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Déplacer Procédures' })
    await dialog.getByLabel('Nouveau parent').selectOption({ label: "Racine de l'espace" })
    await dialog.getByRole('button', { name: 'Déplacer' }).click()

    const confirm = page.getByRole('alertdialog', { name: 'Lever des restrictions héritées ?' })
    await expect(confirm.getByText(/restrictions qu'elle héritait/)).toBeVisible()
    await expect(confirm.getByText('lecture')).toBeVisible()
    await confirm.getByRole('button', { name: 'Déplacer et lever les restrictions' }).click()
    await expect
      .poll(() => state.sent[`POST /pages/${PAGE_IDS.procedures}/move`]?.length ?? 0)
      .toBe(2)
    expect(state.sent[`POST /pages/${PAGE_IDS.procedures}/move`]?.[1]).toMatchObject({
      releaseInherited: true,
    })
  })

  test('sans le droit de poser des restrictions, la confirmation renvoie à qui le peut', async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    state.spaces[0]!.permissions = state.spaces[0]!.permissions.filter(
      (key) => key !== 'page.restrict',
    )
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.procedures}`)

    await tree(page).getByRole('button', { name: 'Actions sur Procédures' }).click()
    await page.getByRole('menuitem', { name: 'Déplacer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Déplacer Procédures' })
    await dialog.getByLabel('Nouveau parent').selectOption({ label: "Racine de l'espace" })
    await dialog.getByRole('button', { name: 'Déplacer' }).click()

    const confirm = page.getByRole('alertdialog', { name: 'Lever des restrictions héritées ?' })
    await expect(
      confirm.getByText(/Seule une personne qui peut poser des restrictions/),
    ).toBeVisible()
    await expect(
      confirm.getByRole('button', { name: 'Déplacer et lever les restrictions' }),
    ).toHaveCount(0)
  })

  test('la navigation se replie en liseré, se déplie, et le garde au rechargement', async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.home}`)

    await page.getByRole('button', { name: 'Replier la navigation' }).click()
    await expect(tree(page)).toHaveCount(0)
    await page.reload()
    await expect(tree(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Déplier la navigation' }).click()
    await expect(tree(page).getByRole('link', { name: 'Accueil' })).toBeVisible()
  })

  test('la navigation se redimensionne au clavier et le double clic rend la largeur de départ', async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.home}`)

    const separator = page.getByRole('separator', { name: 'Largeur de la navigation' })
    const before = Number(await separator.getAttribute('aria-valuenow'))
    await separator.focus()
    await page.keyboard.press('ArrowRight')
    await expect(separator).toHaveAttribute('aria-valuenow', String(before + 16))
    await separator.dblclick()
    await expect(separator).toHaveAttribute('aria-valuenow', String(before))
  })

  test('un espace vide invite à créer la première page', async ({ page }) => {
    await installSpacesApi(page, { pages: [] })
    await page.goto('/espaces/WIKI')

    await expect(page.getByText('Cet espace est vide')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Nouvelle page' })).toHaveCount(2)
  })

  test("un espace archivé le dit partout et n'offre aucune écriture", async ({ page }) => {
    await installSpacesApi(page)
    await page.goto('/espaces/OLD')

    await expect(page.getByText(/Cet espace est archivé : il est en lecture seule/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Nouvelle page' })).toHaveCount(0)
    await page.goto(`/espaces/OLD/pages/${PAGE_IDS.archivedSpacePage}`)
    await expect(page.getByText(/Cet espace est archivé/)).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Page figée' })).toBeVisible()
    await expect(page.locator('[class*="editorFrame"]').getByRole('toolbar')).toHaveCount(0)
  })

  test('les pages archivées se restaurent depuis leur liste', async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto('/espaces/WIKI')

    await page.getByRole('button', { name: 'Pages archivées' }).click()
    const dialog = page.getByRole('dialog', { name: 'Pages archivées' })
    await expect(dialog.getByText('Ancienne page')).toBeVisible()
    await dialog.getByRole('button', { name: 'Restaurer' }).click()
    await expect
      .poll(() => state.pages.find((p) => p.id === PAGE_IDS.archivedOld)?.archivedAt)
      .toBeNull()
  })

  test('une page introuvable ou illisible est un état introuvable, sans indice', async ({
    page,
  }) => {
    await installSpacesApi(page, { hidden: [PAGE_IDS.procedures] })
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.procedures}`)

    await expect(page.getByText('Page introuvable')).toBeVisible()
    await page.getByRole('button', { name: "Retour à l'espace" }).click()
    await expect(page).toHaveURL(/\/espaces\/WIKI$/)

    await page.goto('/espaces/INCONNU')
    await expect(page.getByText('Espace introuvable')).toBeVisible()
  })

  test("l'adresse d'une page de base de connaissances mène au cadre du projet, les deux adresses valent", async ({
    page,
  }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await page.goto(`/espaces/ALP/pages/${PAGE_IDS.knowledgeHome}`)

    await expect(page).toHaveURL(
      new RegExp(`/projets/${PROJECT_IDS.alpha}/documents/${PAGE_IDS.knowledgeHome}$`),
    )
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil du projet' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Documents' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  test("l'onglet « Documents » suit « Feuille de route » et montre la base de connaissances", async ({
    page,
  }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/documents`)

    const roadmap = await page.getByRole('tab', { name: 'Feuille de route' }).boundingBox()
    const documents = await page.getByRole('tab', { name: 'Documents' }).boundingBox()
    const overview = await page.getByRole('tab', { name: 'Aperçu' }).boundingBox()
    expect(roadmap!.x).toBeLessThan(documents!.x)
    expect(documents!.x).toBeLessThan(overview!.x)
    await expect(tree(page).getByRole('link', { name: 'Accueil du projet' })).toBeVisible()
    await tree(page).getByRole('link', { name: 'Accueil du projet' }).click()
    await expect(page).toHaveURL(
      new RegExp(`/projets/${PROJECT_IDS.alpha}/documents/${PAGE_IDS.knowledgeHome}$`),
    )
  })
})
