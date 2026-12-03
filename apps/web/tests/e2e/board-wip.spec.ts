import { installBoardScreens } from '@tests/e2e/support/planningScreens'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { STATUS_IDS } from '@tests/e2e/support/ticketsData'

const BOARD = `/projets/${PROJECT_IDS.alpha}/tableau`

test.use({ viewport: { width: 1440, height: 1100 } })

const header = (page: import('@playwright/test').Page, name: string) =>
  page.getByRole('heading', { level: 3, name: new RegExp(`^${name}`) })

test.describe("limites d'en-cours du tableau", () => {
  test("l'en-tête dit « 2 / 2 » à la limite, avec le texte « Limite atteinte », et rien sans limite", async ({
    page,
  }) => {
    await installBoardScreens(page, { planning: { wipLimits: { [STATUS_IDS.doing]: 2 } } })
    await page.goto(BOARD)

    const progress = header(page, 'En cours')
    await expect(progress).toContainText('2 / 2')
    await expect(progress.locator('..')).toContainText('Limite atteinte')
    await expect(header(page, 'À faire')).not.toContainText('/')
  })

  test("au-dessous de la limite, l'en-tête montre le compte sans alerte", async ({ page }) => {
    await installBoardScreens(page, { planning: { wipLimits: { [STATUS_IDS.doing]: 3 } } })
    await page.goto(BOARD)

    const progress = header(page, 'En cours')
    await expect(progress).toContainText('2 / 3')
    await expect(progress.locator('..')).not.toContainText('Limite')
  })

  test('entrer dans une colonne pleine est permis et signalé, sans blocage', async ({ page }) => {
    const { planning } = await installBoardScreens(page, {
      planning: { wipLimits: { [STATUS_IDS.doing]: 2 } },
    })
    await page.goto(BOARD)
    await page.getByRole('button', { name: /Déplacer ALP-1/ }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /En cours/ })
      .click()

    await expect(page.getByText(/dépasse sa limite d'en-cours/)).toBeVisible()
    await expect(header(page, 'En cours')).toContainText('3 / 2')
    await expect(header(page, 'En cours').locator('..')).toContainText('Limite dépassée')
    expect(planning.sent[`POST /projects/${PROJECT_IDS.alpha}/board/move`]).toHaveLength(1)
  })

  test('avec des limites bloquantes, le déplacement est refusé avec la raison et la carte reste', async ({
    page,
  }) => {
    await installBoardScreens(page, {
      planning: { wipLimits: { [STATUS_IDS.doing]: 2 }, wipBlocking: true },
    })
    await page.goto(BOARD)
    await page.getByRole('button', { name: /Déplacer ALP-1/ }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /En cours/ })
      .click()

    await expect(page.getByText(/a atteint sa limite d'en-cours/)).toBeVisible()
    await expect(header(page, 'En cours')).toContainText('2 / 2')
  })
})
