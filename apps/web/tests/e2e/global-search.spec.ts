import { type Page } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { installSearchApi, type SearchApiState } from '@tests/e2e/support/searchApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'
import { issue, paragraph } from '@tests/e2e/support/ticketsData'

const TICKETS = `/projets/${PROJECT_IDS.alpha}/tickets`

const open = async (page: Page, path: string = '/projets'): Promise<SearchApiState> => {
  const tickets = await installTicketScreens(page, undefined, {
    issues: [
      issue(PROJECT_IDS.alpha, 'ALP-1', 1, 'Page de connexion', {
        description: paragraph('Le <b>formulaire</b> de connexion échoue sur mobile.'),
      }),
      issue(PROJECT_IDS.alpha, 'ALP-2', 2, 'Connexion lente au démarrage'),
      issue(PROJECT_IDS.alpha, 'ALP-3', 3, 'Mettre à jour la documentation'),
    ],
  })
  const search = await installSearchApi(page, [...tickets.issues, ...tickets.otherIssues])
  await page.goto(path)

  return search
}

const field = (page: Page) =>
  page.getByRole('combobox', { name: 'Rechercher dans les tickets et les pages' })

test.describe('recherche globale', () => {
  test('attend deux caractères et une pause avant de chercher, puis surligne les passages', async ({
    page,
  }) => {
    const search = await open(page)

    await field(page).fill('c')
    await expect(page.getByRole('listbox')).toBeHidden()
    expect(search.requests).toHaveLength(0)

    await field(page).pressSequentially('onnexion', { delay: 30 })
    const options = page.getByRole('option')
    await expect(options).toHaveCount(2)
    expect(search.requests).toEqual([{ q: 'connexion', project: [] }])
    await expect(options.first().locator('mark').first()).toHaveText('connexion')
    await expect(options.first()).toContainText('ALP-1')
    await expect(options.first()).toContainText('À faire')
    // Le balisage de la description reste du texte, jamais rendu.
    await expect(options.first()).toContainText('<b>formulaire</b>')
    await expect(options.first().locator('b')).toHaveCount(0)
  })

  test('les flèches changent le résultat actif, Entrée ouvre le ticket', async ({ page }) => {
    await open(page)

    await field(page).fill('connexion')
    const options = page.getByRole('option')
    await expect(options).toHaveCount(2)
    await expect(field(page)).toHaveAttribute(
      'aria-activedescendant',
      (await options.first().getAttribute('id'))!,
    )

    await page.keyboard.press('ArrowDown')
    await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true')
    await expect(field(page)).toHaveAttribute(
      'aria-activedescendant',
      (await options.nth(1).getAttribute('id'))!,
    )
    await page.keyboard.press('ArrowUp')
    await expect(options.first()).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(new RegExp(`${TICKETS}/2$`))
    await expect(
      page.getByRole('heading', { level: 1, name: 'Connexion lente au démarrage' }),
    ).toBeVisible()
    await expect(field(page)).toHaveValue('')
  })

  test('Entrée sur une clé de ticket qui existe ouvre ce ticket directement', async ({ page }) => {
    await open(page)

    await field(page).fill('alp-3')
    await expect(page.getByRole('option')).toHaveCount(1)
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(new RegExp(`${TICKETS}/3$`))
  })

  test("Entrée sur une clé qui n'existe pas mène à la page neutre", async ({ page }) => {
    await open(page)

    await field(page).fill('ALP-99')
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/t\/ALP-99$/)
    await expect(page.getByRole('heading', { name: 'Ticket introuvable' })).toBeVisible()
  })

  test('la touche / donne le focus au champ, sauf quand on tape dans un autre champ', async ({
    page,
  }) => {
    await open(page, TICKETS)

    await page.getByRole('main').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('/')
    await expect(field(page)).toBeFocused()
    await expect(field(page)).toHaveValue('')

    await field(page).blur()
    await page.getByLabel('Titre', { exact: true }).fill('a')
    await page.keyboard.type('/')
    await expect(page.getByLabel('Titre', { exact: true })).toHaveValue('a/')
    await expect(field(page)).not.toBeFocused()
  })

  test('Échap ferme la liste sans perdre le focus', async ({ page }) => {
    await open(page)

    await field(page).fill('connexion')
    await expect(page.getByRole('option').first()).toBeVisible()
    await page.keyboard.press('Escape')

    await expect(page.getByRole('option')).toHaveCount(0)
    await expect(field(page)).toBeFocused()
    await expect(field(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test('dans un projet, la case limite la recherche à ce projet', async ({ page }) => {
    const search = await open(page, TICKETS)

    await field(page).fill('connexion')
    await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(2)
    await page.getByRole('checkbox', { name: 'Rechercher dans ce projet seulement' }).check()

    await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(2)
    expect(search.requests.at(-1)).toEqual({ q: 'connexion', project: [PROJECT_IDS.alpha] })
  })

  test("hors d'un projet, la case de portée n'existe pas", async ({ page }) => {
    await open(page)

    await field(page).fill('connexion')
    await expect(page.getByRole('option').first()).toBeVisible()
    await expect(
      page.getByRole('checkbox', { name: 'Rechercher dans ce projet seulement' }),
    ).toHaveCount(0)
  })

  test('dit quand rien ne correspond', async ({ page }) => {
    await open(page)

    await field(page).fill('introuvable')

    await expect(page.getByText('Aucun résultat ne correspond.')).toBeVisible()
  })

  test('annonce une recherche qui échoue', async ({ page }) => {
    await open(page)
    await page.route(
      (url: URL) => url.pathname === '/api/search',
      (route) => route.fulfill({ status: 500, body: '{}' }),
    )

    await field(page).fill('connexion')

    await expect(page.getByText('La recherche a échoué. Réessayez.')).toBeVisible()
  })

  test('ne lance pas une requête par frappe : les requêtes périmées sont annulées', async ({
    page,
  }) => {
    const search = await open(page)

    await field(page).pressSequentially('connexion lente', { delay: 40 })
    await expect(page.getByRole('option')).toHaveCount(1)

    expect(search.requests.length).toBeLessThanOrEqual(3)
    expect(search.requests.at(-1)?.q).toBe('connexion lente')
  })
})
