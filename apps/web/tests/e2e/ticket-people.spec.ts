/* eslint-disable @typescript-eslint/no-explicit-any */
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'
import { PEOPLE } from '@tests/e2e/support/ticketsData'

const BASE = `/projets/${PROJECT_IDS.alpha}/tickets`
const API = `/projects/${PROJECT_IDS.alpha}/issues`

// Léa Bernard n'a accès au projet que par un groupe : elle n'est pas dans les membres, seulement dans les personnes.
test.describe('personnes à désigner et à mentionner', () => {
  test("désigne une personne qui n'apparaît que dans la route des personnes", async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/3`)

    await page.getByRole('button', { name: 'Modifier : Responsable' }).click()
    const select = page.getByLabel('Responsable', { exact: true })
    await expect(select.getByRole('option', { name: 'Léa Bernard' })).toHaveCount(1)
    await select.selectOption({ label: 'Léa Bernard' })
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.locator('dd').filter({ hasText: 'Léa Bernard' })).toBeVisible()
    expect(state.sent[`PATCH ${API}/3`]?.at(-1)).toEqual({ assigneeId: PEOPLE.lea.id, version: 1 })
  })

  test('la liste vient de la route des personnes, sans texte vide', async ({ page }) => {
    await installTicketScreens(page)
    const requests: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.endsWith('/people')) {
        requests.push(request.url())
      }
    })
    await page.goto(`${BASE}/3`)
    await page.getByRole('button', { name: 'Modifier : Responsable' }).click()

    await expect(page.getByLabel('Responsable', { exact: true })).toBeVisible()
    expect(requests.length).toBeGreaterThan(0)
    expect(requests.every((url) => !url.includes('q='))).toBe(true)
    expect(requests.every((url) => url.includes(`/projects/${PROJECT_IDS.alpha}/people`))).toBe(
      true,
    )
  })

  test("la création d'un ticket propose aussi cette personne", async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(BASE)

    await page.getByRole('button', { name: 'Nouveau ticket' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau ticket' })
    await dialog.getByLabel('Titre (obligatoire)').fill('Ticket pour Léa')
    await dialog.getByLabel('Responsable', { exact: true }).selectOption({ label: 'Léa Bernard' })
    await dialog.getByRole('button', { name: 'Créer le ticket' }).click()

    await expect(dialog).toHaveCount(0)
    expect((state.sent[`POST ${API}`]!.at(-1) as any).assigneeId).toBe(PEOPLE.lea.id)
  })

  test('la mention propose cette personne et envoie son identifiant', async ({ page }) => {
    const state = await installTicketScreens(page)
    await page.goto(`${BASE}/2`)

    await page.getByRole('textbox', { name: 'Ajouter un commentaire' }).click()
    await page.keyboard.type('Bonjour @Lé')
    const list = page.getByRole('listbox', { name: 'Personnes à mentionner' })
    await expect(list.getByRole('option', { name: 'Léa Bernard' })).toBeVisible()
    await page.keyboard.press('Enter')
    await page.keyboard.type('voici le point.')
    await page.getByRole('button', { name: 'Commenter' }).click()

    await expect(page.getByRole('article')).toContainText('@Léa Bernard')
    const body = (state.sent[`POST ${API}/2/comments`]!.at(-1) as any).body
    expect(body.content[0].content[1]).toEqual({
      type: 'mention',
      attrs: { userId: PEOPLE.lea.id, label: 'Léa Bernard' },
    })
  })

  test('le filtre « responsable » de la liste propose aussi cette personne', async ({ page }) => {
    await installTicketScreens(page)
    await page.goto(BASE)

    await expect(
      page
        .getByRole('search')
        .getByLabel('Responsable')
        .getByRole('option', { name: 'Léa Bernard' }),
    ).toHaveCount(1)
  })
})
