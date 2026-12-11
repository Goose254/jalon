import type { Page } from '@playwright/test'

import { pickAssignee } from '@tests/e2e/support/assigneePicker'
import { snap } from '@tests/e2e/support/evidence'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'
import { PEOPLE } from '@tests/e2e/support/ticketsData'

const BASE = `/projets/${PROJECT_IDS.alpha}`
const PATCH_4 = `PATCH /projects/${PROJECT_IDS.alpha}/issues/4`

type Person = { id: string; displayName: string; avatar?: { kind: string; color?: string } }

/** Cinquante personnes dont le nom passe avant celui d'Ada : elle est hors de la première page. */
const CROWD: Person[] = Array.from({ length: 50 }, (_unused, index: number) => ({
  id: `30000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  displayName: `Aaron ${String(index).padStart(2, '0')}`,
}))

/**
 * Les personnes désignables, avatars compris, filtrées par `q` comme le fait l'API et limitées à cinquante. Rend la
 * liste des textes reçus.
 */
const servePeople = async (page: Page, people: Person[]): Promise<(string | null)[]> => {
  const queries: (string | null)[] = []
  await page.route(`**/api/projects/${PROJECT_IDS.alpha}/people**`, (route) => {
    const q: string | null = new URL(route.request().url()).searchParams.get('q')
    queries.push(q)
    const needle: string = (q ?? '').toLowerCase()

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        people: people
          .filter((person: Person): boolean => person.displayName.toLowerCase().includes(needle))
          .slice(0, 50),
      }),
    })
  })

  return queries
}

const TEAM: Person[] = [
  { ...PEOPLE.ada, avatar: { kind: 'initials', color: 'ok' } },
  { ...PEOPLE.sam, avatar: { kind: 'initials', color: 'info' } },
]

const assigneeValue = (page: Page) =>
  page.locator('dd', { has: page.getByRole('button', { name: 'Modifier : Responsable' }) })

test.describe("M'assigner", () => {
  test('sur un ticket sans responsable, un clic assigne Ada', async ({ page }) => {
    const state = await installTicketScreens(page)
    await servePeople(page, TEAM)
    await page.goto(`${BASE}/tickets/4`)

    await page.getByRole('button', { name: "M'assigner", exact: true }).click()

    await expect(assigneeValue(page)).toContainText('Ada Admin')
    expect(state.sent[PATCH_4]!.at(-1)).toMatchObject({ assigneeId: PEOPLE.ada.id })
    await expect(page.getByRole('button', { name: "M'assigner", exact: true })).toHaveCount(0)
  })

  test('un ticket déjà assigné à Ada ne propose rien', async ({ page }) => {
    await installTicketScreens(page)
    await servePeople(page, TEAM)
    await page.goto(`${BASE}/tickets/3`)

    await expect(assigneeValue(page)).toContainText('Ada Admin')
    await expect(page.getByRole('button', { name: "M'assigner", exact: true })).toHaveCount(0)
  })

  test("à 1280 px, « M'assigner » ne recouvre pas le nom du responsable", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await installTicketScreens(page)
    await servePeople(page, TEAM)
    await page.goto(`${BASE}/tickets/2`)

    const button = page.getByRole('button', { name: "M'assigner", exact: true })
    await expect(button).toBeVisible()
    const boxes = await assigneeValue(page).evaluate((value: Element) => {
      const name: DOMRect = value.querySelector('span')!.getBoundingClientRect()
      const action: DOMRect = [...value.querySelectorAll('button')]
        .find((item: Element) => item.textContent === "M'assigner")!
        .getBoundingClientRect()

      return { nameRight: name.right, nameBottom: name.bottom, left: action.left, top: action.top }
    })
    expect(boxes.left >= boxes.nameRight || boxes.top >= boxes.nameBottom).toBe(true)
    await snap(page, 'assign-narrow-side')
  })

  test('Ada reste proposée quand elle est hors des cinquante premières personnes', async ({
    page,
  }) => {
    const state = await installTicketScreens(page)
    await servePeople(page, [...CROWD, ...TEAM])
    await page.goto(`${BASE}/tickets/4`)

    await expect(page.getByRole('button', { name: "M'assigner", exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Modifier : Responsable' }).click()
    await expect(page.getByRole('listbox').getByRole('option').first()).toHaveText(
      /Ada Admin\s*\(moi\)/,
    )
    await expect(page.getByRole('option', { name: 'Aaron 49' })).toBeVisible()
    await page.getByRole('option', { name: /Ada Admin/ }).click()

    await expect(assigneeValue(page)).toContainText('Ada Admin')
    expect(state.sent[PATCH_4]!.at(-1)).toMatchObject({ assigneeId: PEOPLE.ada.id })
  })

  test("dans la création, l'option épinglée en tête, avec son avatar, choisit Ada", async ({
    page,
  }) => {
    const state = await installTicketScreens(page)
    await servePeople(page, TEAM)
    await page.goto(`${BASE}/tickets`)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await expect(dialog.getByRole('group', { name: 'Responsable' })).toContainText('Non assigné')
    await dialog.getByRole('button', { name: 'Changer : Responsable' }).click()
    const first = page.getByRole('listbox').getByRole('option').first()
    await expect(first).toHaveText(/Ada Admin\s*\(moi\)/)
    await expect(first.locator('[data-avatar-size]')).toBeVisible()
    await first.click()
    await expect(dialog.getByRole('group', { name: 'Responsable' })).toContainText('Ada Admin')
    await expect(dialog.getByRole('button', { name: "M'assigner", exact: true })).toHaveCount(0)

    await dialog.getByLabel('Titre (obligatoire)').fill('Relire la page')
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()

    await expect(page).toHaveURL(new RegExp(`${BASE}/tickets/5$`))
    expect(state.sent[`POST /projects/${PROJECT_IDS.alpha}/issues`]!.at(-1)).toMatchObject({
      assigneeId: PEOPLE.ada.id,
    })
  })

  test('dans la création, le bouton assigne Ada sans ouvrir la liste', async ({ page }) => {
    await installTicketScreens(page)
    await servePeople(page, TEAM)
    await page.goto(`${BASE}/tickets`)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await dialog.getByRole('button', { name: "M'assigner", exact: true }).click()

    await expect(dialog.getByRole('group', { name: 'Responsable' })).toContainText('Ada Admin')
    await expect(page.getByRole('listbox')).toHaveCount(0)
  })

  test('le filtre « Moi » de la liste demande les tickets de la personne connectée', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await servePeople(page, TEAM)
    await page.goto(`${BASE}/tickets`)

    const filters = page.getByRole('search', { name: 'Filtrer les tickets' })
    const request = page.waitForRequest(
      (req) =>
        req.method() === 'GET' &&
        new URL(req.url()).pathname === `/api/projects/${PROJECT_IDS.alpha}/issues` &&
        new URL(req.url()).searchParams.get('assignee') === 'me',
    )
    await filters.getByLabel('Responsable').selectOption({ label: 'Moi' })

    await request
    const table = page.getByRole('table', { name: 'Tickets du projet' })
    await expect(table.getByText('Mettre à jour la documentation')).toBeVisible()
    await expect(table.getByText('Page de connexion')).toHaveCount(0)
  })

  test('la touche i assigne Ada sur la fiche', async ({ page }) => {
    const state = await installTicketScreens(page)
    await servePeople(page, TEAM)
    await page.goto(`${BASE}/tickets/4`)
    await expect(page.getByRole('button', { name: "M'assigner", exact: true })).toBeVisible()

    await page.locator('body').press('i')

    await expect(assigneeValue(page)).toContainText('Ada Admin')
    expect(state.sent[PATCH_4]!.at(-1)).toMatchObject({ assigneeId: PEOPLE.ada.id })
  })

  test("g puis i n'assigne pas : i appartient à la séquence", async ({ page }) => {
    const state = await installTicketScreens(page)
    await servePeople(page, TEAM)
    await page.goto(`${BASE}/tickets/4`)
    await expect(page.getByRole('button', { name: "M'assigner", exact: true })).toBeVisible()

    await page.locator('body').press('g')
    await page.locator('body').press('i')
    // Une touche seule après la séquence passe : la page a bien reçu les deux précédentes sans rien envoyer.
    await page.locator('body').press('?')
    await expect(page.getByRole('dialog', { name: 'Raccourcis clavier' })).toBeVisible()

    expect(state.sent[PATCH_4]).toBeUndefined()
    await expect(page.getByRole('button', { name: "M'assigner", exact: true })).toBeVisible()
  })
})

test.describe('choix du responsable par recherche', () => {
  test('saisir une partie du nom interroge le serveur et enregistre la personne choisie', async ({
    page,
  }) => {
    const state = await installTicketScreens(page)
    const queries = await servePeople(page, TEAM)
    await page.goto(`${BASE}/tickets/4`)

    await page.getByRole('button', { name: 'Modifier : Responsable' }).click()
    await expect(page.getByRole('option', { name: /Sam Durand/ })).toBeVisible()
    await expect(
      page.getByRole('listbox').getByRole('option').locator('[data-avatar-size]'),
    ).toHaveCount(2)
    await snap(page, 'assignee-picker-open')
    const searched = page.waitForRequest(
      (req) => new URL(req.url()).searchParams.get('q') === 'dur',
    )
    await pickAssignee(page, 'Responsable', /Sam Durand/, 'dur')
    await searched

    await expect(assigneeValue(page)).toContainText('Sam Durand')
    expect(queries).toContain('dur')
    expect(state.sent[PATCH_4]!.at(-1)).toMatchObject({ assigneeId: PEOPLE.sam.id })
  })
})

test.describe('choix du responsable sur téléphone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true })

  test('la liste tient dans 360 px, avec des options de 44 px au moins', async ({ page }) => {
    await installTicketScreens(page)
    await servePeople(page, TEAM)
    await page.goto(`${BASE}/tickets/4`)

    await page.getByRole('button', { name: 'Modifier : Responsable' }).click()
    const options = page.getByRole('listbox').getByRole('option')
    await expect(options.filter({ hasText: 'Sam Durand' })).toBeVisible()

    const heights: number[] = await options.evaluateAll((elements: Element[]) =>
      elements.map((element: Element): number => element.getBoundingClientRect().height),
    )
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44)
    const listbox = await page.getByRole('listbox').boundingBox()
    expect(listbox!.x).toBeGreaterThanOrEqual(0)
    expect(listbox!.x + listbox!.width).toBeLessThanOrEqual(360)
    expect(
      await page.evaluate((): boolean => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false)
  })
})
