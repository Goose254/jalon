import { type Locator, type Page } from '@playwright/test'

import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS, SEED_PAGES, SPACE_IDS, page as mockPage } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const FOLDER = '60000000-0000-4000-8000-0000000000a1'
const CHILD = '60000000-0000-4000-8000-0000000000a2'
const tree = (page: Page): Locator => page.getByRole('tree', { name: 'Arbre des pages' })
const bar = (page: Page): Locator => page.locator('header[class*="slimBar"]')

const withFolder = () => [
  ...SEED_PAGES(),
  mockPage(FOLDER, SPACE_IDS.wiki, 'Ressources', 'c', {
    kind: 'folder',
    icon: 'book',
    iconColor: 'info',
  }),
  mockPage(CHILD, SPACE_IDS.wiki, 'Modèles', 'a', { parentId: FOLDER, icon: 'clipboard' }),
]

test.describe('documents : dossiers', () => {
  test("un dossier se range dans l'arbre avec son icône, et son contenu se liste", async ({
    page,
  }) => {
    await installSpacesApi(page, { pages: withFolder() })
    await page.goto('/espaces/WIKI')

    const row = tree(page).getByRole('treeitem', { name: /Ressources/ })
    await expect(row).toHaveAttribute('aria-expanded', 'false')
    await row.getByRole('link', { name: 'Ressources' }).click()

    await expect(page).toHaveURL(new RegExp(`/pages/${FOLDER}$`))
    await expect(page.getByRole('heading', { level: 1, name: 'Ressources' })).toBeVisible()
    const listing = page.getByRole('table', { name: 'Contenu du dossier' })
    await expect(listing.getByRole('link', { name: 'Modèles' })).toBeVisible()
    await expect(listing.getByText('Page', { exact: true })).toBeVisible()
    // Un dossier n'a ni éditeur, ni commentaires, ni historique.
    await expect(page.locator('[class*="editorFrame"]')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Panneau de la page' })).toHaveCount(0)
    await expect(page.getByRole('status').filter({ hasText: 'Connecté' })).toHaveCount(0)
  })

  test("« Nouveau dossier » crée un dossier à la racine et l'ouvre en liste", async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto('/espaces/WIKI')

    await page.getByRole('button', { name: 'Nouveau dossier' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau dossier' })
    await dialog.getByLabel('Nom du dossier').fill('Archives 2026')
    await dialog.getByRole('button', { name: 'Créer le dossier' }).click()

    await expect(page).toHaveURL(/\/espaces\/WIKI\/pages\//)
    // La page créée s'ouvre sur son titre, le focus dedans ; Échap le referme.
    await expect(page.getByLabel('Titre de la page')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { level: 1, name: 'Archives 2026' })).toBeVisible()
    await expect(page.getByText('Ce dossier est vide.')).toBeVisible()
    expect(state.sent[`POST /spaces/${SPACE_IDS.wiki}/pages`]?.[0]).toMatchObject({
      title: 'Archives 2026',
      kind: 'folder',
      parentId: null,
    })
  })

  test("depuis un dossier, la liste crée une page dedans ; le menu d'une ligne propose un sous-dossier", async ({
    page,
  }) => {
    const state = await installSpacesApi(page, { pages: withFolder() })
    await page.goto(`/espaces/WIKI/pages/${FOLDER}`)

    await page.getByRole('button', { name: 'Nouvelle page' }).last().click()
    const dialog = page.getByRole('dialog', { name: /Nouvelle sous-page de Ressources/ })
    await dialog.getByLabel('Titre de la page').fill('Charte graphique')
    await dialog.getByRole('button', { name: 'Créer la page' }).click()
    // La page créée s'ouvre sur son titre, le focus dedans ; Échap le referme.
    await expect(page.getByLabel('Titre de la page')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { level: 1, name: 'Charte graphique' })).toBeVisible()
    expect(state.sent[`POST /spaces/${SPACE_IDS.wiki}/pages`]?.[0]).toMatchObject({
      parentId: FOLDER,
      kind: 'page',
    })

    await tree(page).getByRole('button', { name: 'Actions sur Ressources' }).click()
    await expect(page.getByRole('menuitem', { name: 'Nouvelle page ici' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Nouveau sous-dossier' })).toBeVisible()
  })
})

test.describe('documents : conversion', () => {
  test('une page vide devient un dossier, un dossier redevient une page', async ({ page }) => {
    const empty = mockPage(CHILD, SPACE_IDS.wiki, 'Brouillon', 'a', {
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
    })
    const state = await installSpacesApi(page, { pages: [...SEED_PAGES(), empty] })
    await page.goto(`/espaces/WIKI/pages/${CHILD}`)

    await bar(page).getByRole('button', { name: 'Actions sur la page' }).click()
    await page.getByRole('menuitem', { name: 'Convertir en dossier' }).click()
    await expect.poll(() => state.pages.find((p) => p.id === CHILD)?.kind).toBe('folder')
    await expect(page.getByText('Ce dossier est vide.')).toBeVisible()

    await bar(page).getByRole('button', { name: 'Actions sur la page' }).click()
    await page.getByRole('menuitem', { name: 'Convertir en page' }).click()
    await expect.poll(() => state.pages.find((p) => p.id === CHILD)?.kind).toBe('page')
  })

  test('une page qui a du contenu refuse de devenir un dossier, avec la raison', async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.glossary}`)

    await bar(page).getByRole('button', { name: 'Actions sur la page' }).click()
    await page.getByRole('menuitem', { name: 'Convertir en dossier' }).click()
    const dialog = page.getByRole('dialog', { name: 'Conversion impossible' })
    await expect(dialog.getByText(/du contenu, des commentaires/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Compris' }).click()
    await expect(dialog).toHaveCount(0)
  })
})

test.describe('documents : icônes', () => {
  test("le sélecteur d'icône se manie au clavier : recherche, flèches, Entrée", async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)

    await bar(page).getByRole('button', { name: "Changer l'icône" }).click()
    const search = page.getByRole('textbox', { name: 'Chercher une icône' })
    await expect(search).toBeFocused()
    await search.fill('fus')
    await expect(page.getByRole('option')).toHaveCount(1)
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('option', { name: 'Fusée' })).toBeFocused()
    await page.keyboard.press('Enter')

    await expect.poll(() => state.pages.find((p) => p.id === PAGE_IDS.install)?.icon).toBe('rocket')
    expect(state.sent[`PATCH /pages/${PAGE_IDS.install}`]?.[0]).toMatchObject({ icon: 'rocket' })
    await expect(
      tree(page)
        .getByRole('treeitem', { name: /Installation/ })
        .locator('svg')
        .first(),
    ).toBeVisible()
  })

  test('une couleur se choisit parmi des noms de jetons, et « Icône par défaut » efface', async ({
    page,
  }) => {
    const state = await installSpacesApi(page, { pages: withFolder() })
    await page.goto(`/espaces/WIKI/pages/${CHILD}`)

    await bar(page).getByRole('button', { name: "Changer l'icône" }).click()
    await page.getByRole('radio', { name: 'Vert' }).click()
    await expect.poll(() => state.pages.find((p) => p.id === CHILD)?.iconColor).toBe('ok')
    await page.getByRole('button', { name: 'Icône par défaut' }).click()
    await expect.poll(() => state.pages.find((p) => p.id === CHILD)?.icon).toBeNull()
    await expect.poll(() => state.pages.find((p) => p.id === CHILD)?.iconColor).toBeNull()
  })

  test("l'icône se montre dans le chemin, le panneau des liens et les résultats de recherche", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1700, height: 900 })
    await installSpacesApi(page, {
      pages: withFolder(),
      searchHits: [
        {
          kind: 'page',
          id: FOLDER,
          title: 'Ressources',
          pageKind: 'folder',
          icon: 'book',
          iconColor: 'info',
          titleMatches: [],
          spaceId: SPACE_IDS.wiki,
          spaceKey: 'WIKI',
          excerpt: null,
        },
      ],
    })
    await page.goto(`/espaces/WIKI/pages/${CHILD}`)

    await expect(
      page.getByRole('navigation', { name: 'Chemin de la page' }).locator('svg'),
    ).toHaveCount(1)
    await page
      .getByRole('combobox', { name: 'Rechercher dans les tickets et les pages' })
      .fill('Ressources')
    const option = page.getByRole('option', { name: /Ressources/ })
    await expect(option.locator('svg')).toHaveCount(1)
    await expect(option.getByText('Dossier')).toBeVisible()
  })
})

test.describe('documents : liens, favoris et récentes', () => {
  test('« Pages liées » ajoute et retire un lien explicite, avec une note', async ({ page }) => {
    const state = await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.home}?tab=references`)

    const panel = page.getByRole('complementary', { name: 'Informations de la page' })
    await expect(panel.getByRole('heading', { name: 'Pages liées' })).toBeVisible()
    await expect(panel.getByText('Aucune page liée.')).toBeVisible()
    state.searchHits = [
      {
        kind: 'page',
        id: PAGE_IDS.glossary,
        title: 'Glossaire',
        pageKind: 'page',
        icon: null,
        iconColor: null,
        titleMatches: [],
        spaceId: SPACE_IDS.wiki,
        spaceKey: 'WIKI',
        excerpt: null,
      },
    ]
    await panel.getByLabel('Lier une page, un dossier ou un ticket').fill('Glos')
    await page.getByRole('option', { name: /Glossaire/ }).click()
    await panel.getByLabel('Note (facultative)').fill('à relire')
    await panel.getByRole('button', { name: 'Lier', exact: true }).click()

    const list = panel.getByRole('list', { name: 'Pages liées' })
    await expect(list.getByRole('link', { name: 'Glossaire' })).toBeVisible()
    await expect(list.getByText('à relire')).toBeVisible()
    expect(state.sent[`POST /pages/${PAGE_IDS.home}/relations`]?.[0]).toMatchObject({
      target: { kind: 'page', id: PAGE_IDS.glossary },
      note: 'à relire',
    })

    await list.getByRole('button', { name: 'Retirer le lien vers Glossaire' }).click()
    await expect(panel.getByText('Aucune page liée.')).toBeVisible()
  })

  test('un lien vers une page cachée est refusé comme une page inconnue, sans la nommer', async ({
    page,
  }) => {
    const state = await installSpacesApi(page, { hidden: [PAGE_IDS.procedures] })
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.home}?tab=references`)

    state.searchHits = [
      {
        kind: 'page',
        id: PAGE_IDS.procedures,
        title: 'Procédures',
        pageKind: 'page',
        icon: null,
        iconColor: null,
        titleMatches: [],
        spaceId: SPACE_IDS.wiki,
        spaceKey: 'WIKI',
        excerpt: null,
      },
    ]
    const panel = page.getByRole('complementary', { name: 'Informations de la page' })
    await panel.getByLabel('Lier une page, un dossier ou un ticket').fill('Proc')
    await page.getByRole('option', { name: /Procédures/ }).click()
    await panel.getByRole('button', { name: 'Lier', exact: true }).click()

    await expect(panel.getByText('Procédures')).toHaveCount(0)
    await expect(panel.getByText('Aucune page liée.')).toBeVisible()
  })

  test('une étoile met en favori : groupe « Favoris » de la navigation et liste des espaces', async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.install}`)

    const star = bar(page).getByRole('button', { name: 'Ajouter aux favoris' })
    await star.click()
    await expect(bar(page).getByRole('button', { name: 'Retirer des favoris' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(state.favourites).toEqual([PAGE_IDS.install])
    const group = page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('button', { name: 'Favoris' })
    await expect(group).toHaveAttribute('aria-expanded', 'true')

    await page.goto('/espaces')
    await expect(page.getByRole('heading', { name: 'Favoris' })).toBeVisible()
    await page.getByRole('link', { name: /Installation/ }).click()
    await expect(page).toHaveURL(new RegExp(`${PAGE_IDS.install}$`))
  })

  test('une page devenue illisible disparaît des favoris sans erreur ni titre', async ({
    page,
  }) => {
    const state = await installSpacesApi(page)
    state.favourites = [PAGE_IDS.procedures, PAGE_IDS.glossary]
    state.hidden = [PAGE_IDS.procedures]
    await page.goto('/espaces')

    const favourites = page.getByRole('heading', { name: 'Favoris' }).locator('..')
    await expect(favourites.getByRole('link', { name: /Glossaire/ })).toBeVisible()
    await expect(favourites.getByText('Procédures')).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('les pages ouvertes forment les récentes, retrouvées par la résolution du serveur', async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.home}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil' })).toBeVisible()
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.glossary}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Glossaire' })).toBeVisible()

    const nav = page.getByRole('navigation', { name: 'Navigation principale' })
    await nav.getByRole('button', { name: 'Récentes' }).click()
    const recents = nav.getByRole('button', { name: 'Récentes' }).locator('..')
    await expect(recents.getByRole('link', { name: 'Glossaire' })).toBeVisible()
    await expect(recents.getByRole('link', { name: 'Accueil' })).toBeVisible()
  })
})

test.describe('documents : en-tête du projet', () => {
  test("l'en-tête haut se réduit à une ligne quand un document est ouvert, pas sur les autres onglets", async ({
    page,
  }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)
    const tall = page.getByRole('heading', { level: 1 }).first()
    await expect(tall).toBeVisible()
    expect((await tall.boundingBox())!.height).toBeGreaterThan(36)

    await page.goto(`/projets/${PROJECT_IDS.alpha}/documents/${PAGE_IDS.knowledgeHome}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil du projet' })).toBeVisible()
    const tabs = await page.getByRole('tab', { name: 'Documents' }).boundingBox()
    expect(tabs!.y).toBeLessThan(140)
    const editorTop = (await page.locator('[class*="editorFrame"]').boundingBox())!.y
    expect(editorTop).toBeLessThan(260)
    await expect(page.getByText('Refonte du portail').first()).toBeVisible()
  })

  test("passer d'une page à l'autre ne déplace pas l'éditeur", async ({ page }) => {
    await installProjectsApi(page)
    await installSpacesApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/documents/${PAGE_IDS.knowledgeHome}`)
    const top = (): Promise<number> =>
      page
        .locator('[class*="editorFrame"]')
        .boundingBox()
        .then((box) => Math.round(box!.y))
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil du projet' })).toBeVisible()
    const first = await top()

    await page.goto(`/projets/${PROJECT_IDS.alpha}/documents`)
    await tree(page).getByRole('link', { name: 'Accueil du projet' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Accueil du projet' })).toBeVisible()
    await expect.poll(top).toBe(first)
  })
})
