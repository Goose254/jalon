import { type Locator, type Page } from '@playwright/test'

import { installSpacesApi } from '@tests/e2e/support/spacesApi'
import { PAGE_IDS } from '@tests/e2e/support/spacesData'
import { expect, test } from '@tests/e2e/support/test'

const OPEN = `/espaces/WIKI/pages/${PAGE_IDS.install}`
const nav = (page: Page): Locator => page.getByRole('navigation', { name: 'Navigation principale' })
const tree = (page: Page): Locator => page.getByRole('tree', { name: 'Arbre des pages' })
const bar = (page: Page): Locator => page.locator('header[class*="slimBar"]')

test.describe("documents : la navigation porte l'arbre", () => {
  test("l'arbre des pages vit dans la navigation latérale, pas dans la page", async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)

    await expect(nav(page).getByRole('tree', { name: 'Arbre des pages' })).toBeVisible()
    await expect(page.locator('main').getByRole('tree')).toHaveCount(0)
    await expect(nav(page).getByText('Guide interne')).toBeVisible()
    await expect(nav(page).getByRole('link', { name: 'Tous les espaces' })).toBeVisible()
    await expect(nav(page).getByRole('button', { name: 'Nouvelle page' })).toBeVisible()
    await expect(nav(page).getByRole('button', { name: 'Nouveau dossier' })).toBeVisible()
    await expect(
      nav(page).getByRole('searchbox', { name: 'Filtrer les pages par titre' }),
    ).toBeVisible()
    await expect(nav(page).getByRole('link', { name: 'Documents' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  test("la page ouverte est marquée comme l'entrée active, et l'arbre est un arbre au clavier", async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)

    const current = tree(page).getByRole('link', { name: 'Installation' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(
      tree(page)
        .getByRole('treeitem', { name: /Accueil/ })
        .first(),
    ).toHaveAttribute('aria-expanded', 'true')

    await current.focus()
    await page.keyboard.press('ArrowUp')
    await expect(tree(page).getByRole('link', { name: 'Démarrage' })).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(tree(page).getByRole('link', { name: 'Installation' })).toHaveCount(0)
    await page.keyboard.press('ArrowRight')
    await expect(tree(page).getByRole('link', { name: 'Installation' })).toBeVisible()
    await page.keyboard.press('Home')
    await expect(tree(page).getByRole('link', { name: 'Accueil' })).toBeFocused()
    await page.keyboard.type('gl')
    await expect(tree(page).getByRole('link', { name: 'Glossaire' })).toBeFocused()
  })

  test('le filtre rapide liste les pages dont le titre correspond, sans accent ni casse', async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)

    await nav(page)
      .getByRole('searchbox', { name: 'Filtrer les pages par titre' })
      .fill('PROCEDURE')
    const results = nav(page).getByRole('list', { name: 'Pages correspondantes' })
    await expect(results.getByRole('link')).toHaveCount(1)
    await expect(results.getByRole('link', { name: /Procédures/ })).toBeVisible()
    await expect(tree(page)).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(tree(page)).toBeVisible()
  })

  test("la page prend toute la largeur : plus de volet d'arbre à côté du texte", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(bar(page)).toBeVisible()

    const widths = await page.evaluate(() => ({
      nav: document.querySelector('nav')!.getBoundingClientRect().width,
      main: document.getElementById('contenu')!.getBoundingClientRect().width,
      frame: document.querySelector('[class*="docMain"]')!.getBoundingClientRect().width,
    }))

    expect(widths.nav).toBeLessThanOrEqual(320)
    expect(widths.main).toBeGreaterThanOrEqual(1440 - widths.nav - 2)
    // Seul le retrait de page commun à toutes les sections (48 px de chaque côté) sépare le texte des bords.
    expect(widths.frame).toBeGreaterThanOrEqual(widths.main - 96)
  })
})

test.describe('documents : barre fine et panneau latéral', () => {
  test("un document ouvert n'a pas de grand titre : une barre fine d'une ligne", async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)

    const title = page.getByRole('heading', { level: 1, name: 'Installation' })
    await expect(title).toBeVisible()
    expect((await title.boundingBox())!.height).toBeLessThan(32)
    expect((await bar(page).boundingBox())!.height).toBeLessThan(60)
    await expect(page.getByRole('navigation', { name: 'Chemin de la page' })).toBeVisible()
    await expect(bar(page).getByRole('button', { name: "Changer l'icône" })).toBeVisible()
    await expect(bar(page).getByRole('button', { name: 'Ajouter aux favoris' })).toBeVisible()
    await expect(bar(page).getByRole('status')).toContainText('Connecté')
    const editorTop = (await page.locator('[class*="editorFrame"]').boundingBox())!.y
    expect(editorTop).toBeLessThan(200)
  })

  test("les sections sont dans un panneau à droite, fermé au départ, ouvert d'un clic et retenu", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 })
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.home}`)

    await expect(page.getByRole('complementary', { name: 'Informations de la page' })).toHaveCount(
      0,
    )
    await page.getByRole('button', { name: 'Panneau de la page' }).click()
    const panel = page.getByRole('complementary', { name: 'Informations de la page' })
    await expect(panel.getByRole('tab', { name: 'Commentaires' })).toBeVisible()
    await expect(panel.getByText('Un point à vérifier')).toBeVisible()
    const editor = (await page.locator('[class*="docMain"]').boundingBox())!
    const side = (await panel.boundingBox())!
    expect(side.x).toBeGreaterThanOrEqual(editor.x + editor.width - 1)

    await page.reload()
    await expect(panel).toBeVisible()
    await panel.getByRole('button', { name: 'Fermer le panneau' }).click()
    await expect(panel).toHaveCount(0)
    await page.reload()
    await expect(panel).toHaveCount(0)
  })

  test("un onglet nommé dans l'adresse ouvre le panneau sur lui", async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(`/espaces/WIKI/pages/${PAGE_IDS.home}?tab=history`)

    const panel = page.getByRole('complementary', { name: 'Informations de la page' })
    await expect(panel.getByRole('article').first()).toContainText('Relue')
    await panel.getByRole('button', { name: 'Fermer le panneau' }).click()
    await expect(panel).toHaveCount(0)
    await expect(page).not.toHaveURL(/tab=/)
  })

  test('« pleine largeur » lève la mesure de lecture du texte, et se retient', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 })
    await installSpacesApi(page)
    await page.goto(OPEN)
    await expect(bar(page)).toBeVisible()

    const measure = (): Promise<string> =>
      page.evaluate(() =>
        getComputedStyle(document.querySelector('[class*="docMain"]')!).getPropertyValue(
          '--jl-measure',
        ),
      )
    expect((await measure()).trim()).toBe('46rem')
    await bar(page).getByRole('button', { name: 'Texte en pleine largeur' }).click()
    expect((await measure()).trim()).toBe('none')
    await page.reload()
    await expect(bar(page)).toBeVisible()
    expect((await measure()).trim()).toBe('none')
  })
})

test.describe('documents : mode concentration et fenêtre étroite', () => {
  test('le mode concentration masque la navigation et la barre du haut ; Échap le quitte', async ({
    page,
  }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)

    await bar(page)
      .getByRole('button', { name: /Mode concentration/ })
      .click()
    await expect(nav(page)).toBeHidden()
    await expect(page.locator('header[class*="topbar"]')).toBeHidden()
    await expect(bar(page)).toBeVisible()
    const toggle = bar(page).getByRole('button', { name: 'Mode concentration' })
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect(toggle).toHaveAttribute('title', 'Quitter le mode concentration')
    await page.keyboard.press('Escape')
    await expect(nav(page)).toBeVisible()
  })

  test('le mode concentration est gardé pour la session', async ({ page }) => {
    await installSpacesApi(page)
    await page.goto(OPEN)

    await bar(page)
      .getByRole('button', { name: /Mode concentration/ })
      .click()
    await page.reload()
    await expect(nav(page)).toBeHidden()
  })

  test("en fenêtre étroite l'arbre s'ouvre en tiroir : focus, Échap, fermeture au choix d'une page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 700, height: 800 })
    await installSpacesApi(page)
    await page.goto(OPEN)

    await expect(page.getByRole('tree', { name: 'Arbre des pages' })).toBeHidden()
    const opener = page.getByRole('button', { name: 'Ouvrir la navigation' })
    await opener.click()
    await expect(tree(page)).toBeVisible()
    await expect(nav(page).getByRole('button', { name: 'Fermer' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(tree(page)).toBeHidden()
    await expect(opener).toBeFocused()

    await opener.click()
    await tree(page).getByRole('link', { name: 'Glossaire' }).click()
    await expect(page).toHaveURL(new RegExp(`${PAGE_IDS.glossary}$`))
    await expect(tree(page)).toBeHidden()
  })
})
