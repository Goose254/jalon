import { type Locator, type Page } from '@playwright/test'

import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'

// Les boutons radio d'un filtre segmenté sont masqués : la personne clique sur le segment.
const segment = (page: Page, name: string | RegExp): Locator =>
  page.locator('label', { hasText: name })

const table = (page: Page): Locator => page.getByRole('table', { name: 'Projets' })

test.describe('liste des projets', () => {
  test("l'accueil mène à la liste, qui filtre et cherche", async ({ page }) => {
    await installProjectsApi(page)
    await page.goto('/')

    await expect(page).toHaveURL(/\/projets$/)
    await expect(table(page).getByText('Refonte du portail')).toBeVisible()
    await expect(table(page).getByText('Application mobile')).toBeVisible()
    await expect(table(page).getByText('Migration des archives')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Projets' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    await segment(page, 'Archivés').click()
    await expect(table(page).getByText('Migration des archives')).toBeVisible()
    await expect(table(page).getByText('Refonte du portail')).toHaveCount(0)

    await segment(page, 'Tous').click()
    await expect(table(page).getByText('Migration des archives')).toBeVisible()
    await expect(table(page).getByText('Refonte du portail')).toBeVisible()

    await page.getByRole('searchbox', { name: 'Rechercher un projet' }).fill('bet')
    await expect(table(page).getByText('Application mobile')).toBeVisible()
    await expect(table(page).getByText('Refonte du portail')).toHaveCount(0)

    await page.getByRole('searchbox', { name: 'Rechercher un projet' }).fill('introuvable')
    await expect(page.getByText('Aucun projet ne correspond à cette recherche')).toBeVisible()
  })

  test('affiche le rôle en mots simples et ouvre un projet au clavier', async ({ page }) => {
    await installProjectsApi(page)
    await page.goto('/projets')

    await expect(page.getByRole('row', { name: /Refonte du portail/ })).toContainText(
      'Administrateur',
    )
    await expect(page.getByRole('row', { name: /Application mobile/ })).toContainText('Membre')

    await page.getByRole('row', { name: /Refonte du portail/ }).focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets$`))
    await expect(page.getByRole('heading', { level: 1, name: 'Refonte du portail' })).toBeVisible()
  })

  test("sans le droit de créer : pas de bouton, et l'état vide parle d'invitation", async ({
    page,
  }) => {
    await installProjectsApi(page, { instancePermissions: [], projects: [] })
    await page.goto('/projets')

    await expect(page.getByRole('button', { name: 'Nouveau projet' })).toHaveCount(0)
    await expect(page.getByText("sur invitation d'un administrateur de ce projet")).toBeVisible()
  })

  test("avec le droit de créer : l'état vide propose de créer", async ({ page }) => {
    await installProjectsApi(page, { projects: [] })
    await page.goto('/projets')

    await expect(page.getByRole('heading', { name: "Aucun projet pour l'instant" })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Nouveau projet' })).toHaveCount(2)
  })

  test("montre l'échec du chargement avec de quoi réessayer", async ({ page }) => {
    await installProjectsApi(page)
    await page.route('**/api/projects?*', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    )
    await page.goto('/projets')

    await expect(page.getByRole('alert')).toContainText('Impossible de charger les projets')
    await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible()
  })
})

test.describe('création', () => {
  test('suggère la clé, refuse une clé prise, puis ouvre le projet créé', async ({ page }) => {
    const state = await installProjectsApi(page)
    await page.goto('/projets')

    await page.getByRole('button', { name: 'Nouveau projet' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau projet' })
    await dialog.getByLabel('Nom').fill('Atelier des pâtes')
    await expect(dialog.getByLabel('Clé')).toHaveValue('ADP')

    await dialog.getByLabel('Clé').fill('alp')
    await expect(dialog.getByLabel('Clé')).toHaveValue('ALP')
    await dialog.getByRole('button', { name: 'Créer le projet' }).click()
    await expect(dialog.getByText('Cette clé est déjà utilisée par un autre projet.')).toBeVisible()
    await expect(dialog.getByLabel('Clé')).toHaveAttribute('aria-invalid', 'true')

    await dialog.getByLabel('Clé').fill('ATP')
    await dialog.getByLabel('Catégorie').fill('Cuisine')
    await dialog.getByRole('button', { name: 'Créer le projet' }).click()

    await expect(page).toHaveURL(/\/projets\/10000000-/)
    await expect(page.getByRole('heading', { level: 1, name: 'Atelier des pâtes' })).toBeVisible()
    expect(state.sent['POST /projects']?.at(-1)).toMatchObject({
      key: 'ATP',
      name: 'Atelier des pâtes',
      category: 'Cuisine',
      leadId: '00000000-0000-4000-8000-000000000001',
    })
  })

  test('refuse une clé mal formée avant tout envoi et se ferme avec Échap', async ({ page }) => {
    const state = await installProjectsApi(page)
    await page.goto('/projets')

    await page.getByRole('button', { name: 'Nouveau projet' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau projet' })
    await dialog.getByLabel('Nom').fill('Un projet')
    await dialog.getByLabel('Clé').fill('1')
    await dialog.getByRole('button', { name: 'Créer le projet' }).click()
    await expect(dialog.getByText('La clé doit compter de 2 à 10 caractères')).toBeVisible()
    expect(state.sent['POST /projects']).toBeUndefined()

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })

  test('choisit un autre responsable au clavier', async ({ page }) => {
    const state = await installProjectsApi(page)
    await page.goto('/projets')

    await page.getByRole('button', { name: 'Nouveau projet' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau projet' })
    await dialog.getByLabel('Nom').fill('Chantier')
    await dialog.getByRole('button', { name: 'Retirer la personne choisie' }).click()
    await dialog.getByLabel('Responsable').fill('jul')
    await page.getByRole('option', { name: /Julien Moreau/ }).waitFor()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(dialog.getByText('julien.moreau@example.com')).toBeVisible()

    await dialog.getByRole('button', { name: 'Créer le projet' }).click()
    await expect(page).toHaveURL(/\/projets\/10000000-/)
    expect(state.sent['POST /projects']?.at(-1)).toMatchObject({
      leadId: '30000000-0000-4000-8000-000000000002',
    })
  })
})

test.describe('page du projet', () => {
  test('montre un projet introuvable sans rien révéler', async ({ page }) => {
    await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.hidden}`)

    await expect(page.getByRole('heading', { name: 'Projet introuvable' })).toBeVisible()
    await expect(page.getByText("Ce projet n'existe pas ou vous n'y avez pas accès.")).toBeVisible()
    await page.getByRole('button', { name: 'Retour aux projets' }).click()
    await expect(page).toHaveURL(/\/projets$/)
  })

  test("l'aperçu dit ce que l'on sait du projet", async ({ page }) => {
    await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/apercu`)

    await expect(page.getByRole('heading', { level: 1, name: 'Refonte du portail' })).toBeVisible()
    await expect(page.getByText('Reprise du portail des équipes.')).toBeVisible()
    await expect(page.getByText('5 accès accordés')).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Paramètres' })).toBeVisible()
  })

  test('les onglets se suivent par le chemin, et les réglages se règlent par section selon le droit', async ({
    page,
  }) => {
    await installProjectsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.beta}`)

    await expect(page.getByRole('tab', { name: 'Aperçu' })).toBeVisible()
    await page.getByRole('tab', { name: 'Paramètres' }).click()
    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.beta}/parametres/membres$`))
    await expect(page.getByRole('button', { name: 'Ajouter un membre' })).toHaveCount(0)
    const sections = page.getByRole('navigation', { name: 'Sections des paramètres' })
    await expect(sections.getByRole('link')).toHaveText(['Membres'])

    await page.goto(`/projets/${PROJECT_IDS.beta}/parametres/general`)
    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.beta}/tickets$`))
  })
})
