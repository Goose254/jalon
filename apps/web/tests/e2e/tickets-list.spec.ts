import { type Page } from '@playwright/test'

import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { project } from '@tests/e2e/support/projectsData'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketsApi } from '@tests/e2e/support/ticketsApi'
import { issue, TYPE_IDS } from '@tests/e2e/support/ticketsData'

const table = (page: Page) => page.getByRole('table', { name: 'Tickets du projet' })

test.describe('liste des tickets', () => {
  test("l'ouverture d'un projet mène aux tickets, premier onglet", async ({ page }) => {
    await installProjectsApi(page)
    await installTicketsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}`)

    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets$`))
    const tabs = page.getByRole('tab')
    await expect(tabs.first()).toHaveText('Tickets')
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('tab', { name: 'Aperçu' })).toBeVisible()
    await expect(table(page).getByRole('row')).toHaveCount(5)
    await expect(table(page)).toContainText('ALP-4')
    await expect(table(page)).toContainText('Très haute')
    await expect(table(page).getByRole('row', { name: /Page de connexion/ })).toContainText(
      'En cours',
    )
    await expect(table(page).getByRole('row', { name: /Page de connexion/ })).toContainText(
      'Sam Durand',
    )
  })

  test("les filtres vivent dans l'adresse et survivent à un rechargement", async ({ page }) => {
    await installProjectsApi(page)
    await installTicketsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)
    await expect(table(page)).toContainText('ALP-4')

    await page.getByLabel('Type', { exact: true }).selectOption({ label: 'Bug' })
    await expect(page).toHaveURL(new RegExp(`type=${TYPE_IDS.bug}`))
    await expect(table(page).getByRole('row')).toHaveCount(2)
    await expect(table(page)).toContainText('Erreur 500')

    await page.reload()
    await expect(page.getByLabel('Type', { exact: true })).toHaveValue(TYPE_IDS.bug)
    await expect(table(page).getByRole('row')).toHaveCount(2)

    await page.getByLabel('Type', { exact: true }).selectOption({ label: 'Tous les types' })
    await page.getByLabel('Responsable', { exact: true }).selectOption({ label: 'Non assigné' })
    await expect(page).toHaveURL(/assignee=none/)
    await expect(table(page).getByRole('row')).toHaveCount(3)

    await page.getByLabel('Responsable', { exact: true }).selectOption({ label: 'Moi' })
    await expect(page).toHaveURL(/assignee=me/)
    await expect(table(page).getByRole('row')).toHaveCount(2)
    await expect(table(page)).toContainText('Mettre à jour la documentation')

    await page.getByLabel('Responsable', { exact: true }).selectOption({ label: 'Tout le monde' })
    await page.getByLabel('Titre', { exact: true }).fill('connexion')
    await expect(page).toHaveURL(/q=connexion/)
    await expect(table(page).getByRole('row')).toHaveCount(2)
  })

  test('ouvre un ticket au clic sur sa ligne', async ({ page }) => {
    await installProjectsApi(page)
    await installTicketsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)

    await table(page)
      .getByRole('row', { name: /Page de connexion/ })
      .click()
    await expect(page).toHaveURL(new RegExp(`/projets/${PROJECT_IDS.alpha}/tickets/2$`))
    await expect(page.getByRole('heading', { level: 1, name: 'Page de connexion' })).toBeVisible()
  })

  test('charge la suite avec le curseur', async ({ page }) => {
    const many = Array.from({ length: 60 }, (_, index) =>
      issue(PROJECT_IDS.alpha, `ALP-${index + 1}`, index + 1, `Ticket numéro ${index + 1}`),
    )
    await installProjectsApi(page)
    await installTicketsApi(page, { issues: many })
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)

    await expect(table(page).getByRole('row')).toHaveCount(51)
    await expect(page.getByText('50 tickets affichés')).toBeVisible()
    await page.getByRole('button', { name: 'Charger plus' }).click()
    await expect(table(page).getByRole('row')).toHaveCount(61)
    await expect(page.getByRole('button', { name: 'Charger plus' })).toHaveCount(0)
  })

  test('états vide, filtré sans résultat et en échec', async ({ page }) => {
    await installProjectsApi(page)
    await installTicketsApi(page, { issues: [] })
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)
    await expect(page.getByRole('heading', { name: "Aucun ticket pour l'instant" })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Nouveau ticket' })).toHaveCount(2)

    await page.getByLabel('Titre', { exact: true }).fill('rien')
    await expect(page.getByRole('heading', { name: 'Aucun résultat' })).toBeVisible()
    await page.getByRole('button', { name: 'Effacer les filtres' }).click()
    await expect(page).not.toHaveURL(/q=/)
    await expect(page.getByLabel('Titre', { exact: true })).toHaveValue('')
  })

  test("montre l'échec du chargement avec de quoi réessayer", async ({ page }) => {
    await installProjectsApi(page)
    await installTicketsApi(page)
    await page.route(/\/api\/projects\/[^/]+\/issues\?/, (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    )
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)

    await expect(page.getByRole('alert')).toContainText('Impossible de charger')
    await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible()
  })

  test('sans le droit de créer : pas de bouton', async ({ page }) => {
    await installProjectsApi(page, {
      projects: [
        project(PROJECT_IDS.alpha, 'ALP', 'Refonte du portail', { permissions: ['project.read'] }),
      ],
    })
    await installTicketsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.alpha}/tickets`)

    await expect(table(page)).toContainText('ALP-4')
    await expect(page.getByRole('button', { name: 'Nouveau ticket' })).toHaveCount(0)
  })

  test("un projet inconnu ou illisible donne la même page d'introuvable", async ({ page }) => {
    await installProjectsApi(page)
    await installTicketsApi(page)
    await page.goto(`/projets/${PROJECT_IDS.hidden}/tickets/1`)

    await expect(page.getByRole('heading', { name: 'Projet introuvable' })).toBeVisible()
  })
})
