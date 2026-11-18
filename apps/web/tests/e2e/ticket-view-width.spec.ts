import { type Locator, type Page } from '@playwright/test'

import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'

const TICKET = `/projets/${PROJECT_IDS.alpha}/tickets/2`

type Edges = { left: number; right: number }

const edges = async (locator: Locator): Promise<Edges> => {
  const box = (await locator.boundingBox())!

  return { left: Math.round(box.x), right: Math.round(box.x + box.width) }
}

/** Mêmes bords, à la bordure d'un champ près. */
const expectSame = (actual: Edges | undefined, expected: Edges | undefined): void => {
  expect(Math.abs(actual!.left - expected!.left)).toBeLessThanOrEqual(2)
  expect(Math.abs(actual!.right - expected!.right)).toBeLessThanOrEqual(2)
}

/** Les blocs de la colonne principale : description, onglets, éditeur de commentaire. */
const column = async (page: Page): Promise<Record<string, Edges>> => ({
  description: await edges(page.locator('section[aria-labelledby="ticket-description"]')),
  tabs: await edges(page.getByRole('tablist')),
  editor: await edges(page.getByRole('textbox', { name: 'Ajouter un commentaire' }).locator('..')),
})

test.use({ viewport: { width: 1920, height: 1080 } })

test.describe('fiche du ticket sur grand écran', () => {
  test('la description, les onglets et le commentaire partagent les bords de la colonne', async ({
    page,
  }) => {
    await installTicketScreens(page)
    await page.goto(TICKET)
    await expect(page.getByText('Reprendre le formulaire de connexion.')).toBeVisible()

    const blocks = await column(page)
    const description = blocks['description']!
    expect(description.right - description.left).toBeGreaterThan(1100)
    expectSame(blocks['tabs'], description)
    expectSame(blocks['editor'], description)

    // « Modifier » s'aligne sur le bord droit de la colonne.
    const edit = await edges(page.getByRole('button', { name: 'Modifier', exact: true }))
    expect(Math.abs(edit.right - description.right)).toBeLessThanOrEqual(1)
  })

  test("en modification, l'éditeur de la description prend les mêmes bords", async ({ page }) => {
    await installTicketScreens(page)
    await page.goto(TICKET)
    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    const editor = page.getByRole('textbox', { name: 'Description' })
    await expect(editor).toBeVisible()

    const blocks = await column(page)
    const box = await edges(editor.locator('xpath=ancestor::*[contains(@class, "documentEditor")]'))
    expectSame(box, blocks['description'])
    expectSame(blocks['tabs'], blocks['description'])
  })
})
