import { type Page } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { SPRINT_IDS, VERSION_IDS } from '@tests/e2e/support/releasesApi'
import { expect, test } from '@tests/e2e/support/test'
import { installPlanningScreens } from '@tests/e2e/support/ticketsApi'

const LIST = `/projets/${PROJECT_IDS.alpha}/tickets`

const table = (page: Page) => page.getByRole('table', { name: 'Tickets du projet' })

const keys = async (page: Page): Promise<string[]> =>
  table(page).locator('tbody tr td:nth-child(2)').allTextContents()

const open = async (page: Page, path: string = LIST): Promise<void> => {
  const { tickets } = await installPlanningScreens(page)
  tickets.issues[1]!.points = 5
  tickets.issues[1]!.fixVersion = { id: VERSION_IDS.next, name: '1.1', state: 'unreleased' }
  tickets.issues[1]!.sprint = { id: SPRINT_IDS.active, name: 'Sprint 4', state: 'active' }
  tickets.issues[2]!.points = 2
  tickets.issues[2]!.fixVersion = { id: VERSION_IDS.later, name: '1.2', state: 'unreleased' }
  tickets.issues[3]!.points = 13
  await page.goto(path)
  await expect(table(page)).toBeVisible()
}

const panel = (page: Page) => page.getByRole('dialog', { name: 'Plus de filtres' })

test.describe('liste : planification', () => {
  test('montre les points et la version quand ils existent', async ({ page }) => {
    // Assez large pour garder toutes les colonnes : plus étroit, points et version sont retirés.
    await page.setViewportSize({ width: 1920, height: 900 })
    await open(page)

    await expect(table(page).getByRole('columnheader', { name: 'Points' })).toBeVisible()
    await expect(table(page).getByRole('columnheader', { name: 'Version' })).toBeVisible()
    const row = table(page).locator('tbody tr', { hasText: 'ALP-2' })
    await expect(row.getByLabel('5 points')).toBeVisible()
    await expect(row.getByText('1.1')).toBeVisible()
    await expect(
      table(page)
        .locator('tbody tr', { hasText: 'ALP-1' })
        .getByLabel(/points?$/),
    ).toHaveCount(0)
  })

  test("filtre par version, par sprint et par estimation, tout dans l'adresse", async ({
    page,
  }) => {
    await open(page)

    await page.getByRole('button', { name: 'Plus de filtres' }).click()
    await panel(page).getByLabel('Version', { exact: true }).selectOption({ label: '1.1' })
    await expect(page).toHaveURL(new RegExp(`version=${VERSION_IDS.next}`))
    await expect.poll(() => keys(page)).toEqual(['ALP-2'])

    await panel(page).getByLabel('Version', { exact: true }).selectOption({ label: 'Sans version' })
    await expect(page).toHaveURL(/version=none/)
    await expect.poll(() => keys(page)).toEqual(['ALP-4', 'ALP-1'])

    await panel(page)
      .getByLabel('Version', { exact: true })
      .selectOption({ label: 'Toutes les versions' })
    await panel(page).getByLabel('Sprint', { exact: true }).selectOption({ label: 'Sprint 4' })
    await expect(page).toHaveURL(new RegExp(`sprint=${SPRINT_IDS.active}`))
    await expect.poll(() => keys(page)).toEqual(['ALP-2'])

    await panel(page).getByLabel('Sprint', { exact: true }).selectOption({ label: 'Sans sprint' })
    await panel(page).getByLabel('Estimé ou non').selectOption({ label: 'Non estimés' })
    await expect(page).toHaveURL(/hasPoints=false/)
    await expect.poll(() => keys(page)).toEqual(['ALP-1'])

    await panel(page).getByLabel('Estimé ou non').selectOption({ label: 'Estimés' })
    await expect(page).toHaveURL(/hasPoints=true/)
    await expect.poll(() => keys(page)).toEqual(['ALP-4', 'ALP-3'])
  })

  test("les pastilles nomment la version et le sprint, et l'adresse les rétablit au rechargement", async ({
    page,
  }) => {
    await open(
      page,
      `${LIST}?version=${VERSION_IDS.next}&sprint=${SPRINT_IDS.active}&hasPoints=true`,
    )

    const chips = page.getByRole('group', { name: 'Filtres actifs' })
    await expect(chips.getByText('Version : 1.1')).toBeVisible()
    await expect(chips.getByText('Sprint : Sprint 4')).toBeVisible()
    await expect(chips.getByText('Estimés')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Plus de filtres (3 actifs)' })).toBeVisible()
    await expect.poll(() => keys(page)).toEqual(['ALP-2'])

    await chips.getByRole('button', { name: 'Retirer le filtre : Estimés' }).click()
    await expect(page).not.toHaveURL(/hasPoints/)
  })

  test("trie par points et par rang, le tri reste dans l'adresse", async ({ page }) => {
    await open(page)

    await page.getByLabel('Trier par').selectOption({ label: 'Points' })
    await page.getByLabel('Ordre').selectOption({ label: 'Croissant' })
    await expect(page).toHaveURL(/sort=points/)
    await expect.poll(() => keys(page)).toEqual(['ALP-3', 'ALP-2', 'ALP-4', 'ALP-1'])

    await page.getByLabel('Trier par').selectOption({ label: 'Rang' })
    await expect(page).toHaveURL(/sort=rank/)
    await expect.poll(() => keys(page)).toEqual(['ALP-1', 'ALP-2', 'ALP-3', 'ALP-4'])

    await page.reload()
    await expect(page.getByLabel('Trier par')).toHaveValue('rank')
  })
})
