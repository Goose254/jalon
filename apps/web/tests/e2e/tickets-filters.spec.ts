import { type Page } from '@playwright/test'

import { installProjectsApi, PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketsApi } from '@tests/e2e/support/ticketsApi'
import { OPTION_IDS, STATUS_IDS } from '@tests/e2e/support/ticketsData'

const LIST = `/projets/${PROJECT_IDS.alpha}/tickets`

const table = (page: Page) => page.getByRole('table', { name: 'Tickets du projet' })

const keys = async (page: Page): Promise<string[]> =>
  table(page).locator('tbody tr td:nth-child(2)').allTextContents()

const open = async (page: Page, path: string = LIST): Promise<void> => {
  await installProjectsApi(page)
  await installTicketsApi(page)
  await page.goto(path)
  await expect(page.getByRole('search', { name: 'Filtrer les tickets' })).toBeVisible()
}

const panel = (page: Page) => page.getByRole('dialog', { name: 'Plus de filtres' })

test.describe('tri de la liste', () => {
  test("trie par priorité croissante et garde le tri dans l'adresse", async ({ page }) => {
    await open(page)
    expect(await keys(page)).toEqual(['ALP-4', 'ALP-3', 'ALP-2', 'ALP-1'])

    await page.getByLabel('Trier par').selectOption({ label: 'Priorité' })
    await page.getByLabel('Ordre').selectOption({ label: 'Croissant' })

    await expect(page).toHaveURL(/sort=priority/)
    await expect(page).toHaveURL(/order=asc/)
    await expect.poll(() => keys(page)).toEqual(['ALP-3', 'ALP-2', 'ALP-1', 'ALP-4'])

    await page.reload()
    await expect(page.getByLabel('Trier par')).toHaveValue('priority')
    await expect(page.getByLabel('Ordre')).toHaveValue('asc')
    await expect.poll(() => keys(page)).toEqual(['ALP-3', 'ALP-2', 'ALP-1', 'ALP-4'])
  })

  test('le tri par échéance place les tickets sans échéance en dernier', async ({ page }) => {
    await open(page)

    await page.getByLabel('Trier par').selectOption({ label: 'Échéance' })

    await expect.poll(async () => (await keys(page))[0]).toBe('ALP-2')
  })

  test("le tri n'est pas un filtre : pas de pastille ni de « Tout effacer »", async ({ page }) => {
    await open(page)

    await page.getByLabel('Trier par').selectOption({ label: 'Création' })

    await expect(page.getByRole('group', { name: 'Filtres actifs' })).toHaveCount(0)
  })
})

test.describe('plus de filtres', () => {
  test('la barre reste légère : les filtres avancés sont dans le panneau', async ({ page }) => {
    await open(page)

    await expect(page.getByLabel('Priorité', { exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'Plus de filtres' }).click()

    const dialog = panel(page)
    await expect(dialog).toBeVisible()
    for (const name of [
      'Priorité',
      'Avancement',
      'Déclarant',
      'Epic parent',
      'Étiquettes',
      'Environnement',
    ]) {
      await expect(dialog.getByText(name, { exact: true }).first()).toBeVisible()
    }
    await expect(dialog.getByLabel('Échéance à partir du')).toBeVisible()
    await expect(dialog.getByLabel("Échéance jusqu'au")).toBeVisible()
    await expect(dialog.getByRole('checkbox', { name: /Que je suis/ })).toBeVisible()
  })

  test("priorité, avancement et étiquette vont dans l'adresse et filtrent la liste", async ({
    page,
  }) => {
    await open(page)
    await page.getByRole('button', { name: 'Plus de filtres' }).click()
    const dialog = panel(page)

    await dialog.getByRole('checkbox', { name: 'Haute', exact: true }).check()
    await expect(page).toHaveURL(/priority=high/)
    await expect(table(page).getByRole('row')).toHaveCount(2)
    await expect(table(page)).toContainText('ALP-1')

    await dialog.getByRole('checkbox', { name: 'Très haute' }).check()
    await expect(page).toHaveURL(/priority=high&priority=highest/)
    await expect(table(page).getByRole('row')).toHaveCount(3)

    await dialog.getByRole('checkbox', { name: 'Terminé' }).check()
    await expect(page).toHaveURL(/category=done/)
    await expect(page.getByRole('heading', { name: 'Aucun résultat' })).toBeVisible()
  })

  test('étiquettes, échéances, déclarant, « que je suis » et champ personnalisé', async ({
    page,
  }) => {
    await open(page)
    await page.getByRole('button', { name: 'Plus de filtres' }).click()
    const dialog = panel(page)

    await dialog.getByRole('textbox', { name: 'Étiquettes' }).fill('ux')
    await dialog.getByRole('textbox', { name: 'Étiquettes' }).press('Enter')
    await expect(page).toHaveURL(/label=ux/)
    await expect.poll(() => keys(page)).toEqual(['ALP-2'])

    await dialog.getByLabel('Échéance à partir du').fill('2026-11-01')
    await dialog.getByLabel("Échéance jusqu'au").fill('2026-12-31')
    await expect(page).toHaveURL(/dueAfter=2026-11-01/)
    await expect(page).toHaveURL(/dueBefore=2026-12-31/)
    await expect.poll(() => keys(page)).toEqual(['ALP-2'])

    await dialog.getByLabel('Déclarant').selectOption({ label: 'Moi' })
    await expect(page).toHaveURL(/reporter=me/)

    await dialog.getByLabel('Environnement').selectOption({ label: 'Production' })
    await expect(page).toHaveURL(new RegExp(`cf\\.environnement=${OPTION_IDS.prod}`))

    await dialog.getByRole('checkbox', { name: /Que je suis/ }).check()
    await expect(page).toHaveURL(/watching=true/)
    await expect(page.getByRole('button', { name: /Plus de filtres \(\d actifs\)/ })).toBeVisible()
  })

  test('un champ personnalisé de texte attend une pause avant de filtrer', async ({ page }) => {
    await open(page)
    await page.getByRole('button', { name: 'Plus de filtres' }).click()

    await panel(page).getByLabel('Estimation').fill('13')

    await expect(page).toHaveURL(/cf\.estimation=13/)
  })

  test('Échap ferme le panneau et le focus revient sur son bouton', async ({ page }) => {
    await open(page)
    const button = page.getByRole('button', { name: 'Plus de filtres' })

    await button.focus()
    await page.keyboard.press('Enter')
    await expect(panel(page)).toBeVisible()
    await page.keyboard.press('Escape')

    await expect(panel(page)).toHaveCount(0)
    await expect(button).toBeFocused()
  })
})

test.describe('filtres actifs', () => {
  test("une pastille par valeur, retirable d'un clic, « Tout effacer » vide l'adresse", async ({
    page,
  }) => {
    await open(
      page,
      `${LIST}?priority=high&priority=highest&status=${STATUS_IDS.todo}&label=ux&dueBefore=2026-12-31`,
    )

    const group = page.getByRole('group', { name: 'Filtres actifs' })
    await expect(group.getByRole('listitem')).toHaveCount(5)
    await expect(group).toContainText('Priorité : Haute')
    await expect(group).toContainText('Priorité : Très haute')
    await expect(group).toContainText('Statut : À faire')
    await expect(group).toContainText('Étiquette : ux')
    await expect(group).toContainText("Échéance jusqu'au 31/12/2026")

    await group.getByRole('button', { name: 'Retirer le filtre : Priorité : Haute' }).click()
    await expect(page).toHaveURL(/priority=highest/)
    await expect(page).not.toHaveURL(/priority=high&/)
    await expect(group.getByRole('listitem')).toHaveCount(4)

    await group.getByRole('button', { name: 'Tout effacer' }).click()
    await expect(page).not.toHaveURL(/\?/)
    await expect(group).toHaveCount(0)
    await expect(table(page).getByRole('row')).toHaveCount(5)
  })

  test("une liste partagée avec plusieurs valeurs s'affiche : la barre dit « Plusieurs valeurs »", async ({
    page,
  }) => {
    await open(page, `${LIST}?status=${STATUS_IDS.todo}&status=${STATUS_IDS.doing}`)

    await expect(page.getByRole('search').getByLabel('Statut')).toHaveValue('__many__')
    await expect(
      page.getByRole('search').getByLabel('Statut').locator('option:checked'),
    ).toHaveText('Plusieurs valeurs')
    await expect(table(page).getByRole('row')).toHaveCount(5)

    await page.getByRole('search').getByLabel('Statut').selectOption({ label: 'En cours' })
    await expect(page).toHaveURL(new RegExp(`status=${STATUS_IDS.doing}$`))
    await expect(table(page).getByRole('row')).toHaveCount(2)
  })

  test("une valeur inconnue dans l'adresse est écartée au lieu de casser la liste", async ({
    page,
  }) => {
    await open(page, `${LIST}?priority=urgent&sort=titre&dueBefore=demain`)

    await expect(table(page).getByRole('row')).toHaveCount(5)
    await expect(page.getByRole('group', { name: 'Filtres actifs' })).toHaveCount(0)
  })
})
