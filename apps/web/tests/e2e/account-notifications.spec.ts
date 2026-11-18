import { mockAccountApi, type AccountApi } from '@tests/e2e/support/accountApi'
import { expect, test } from '@tests/e2e/support/test'

const PAGE: string = '/compte/securite'

test.describe('préférences de notification', () => {
  test("bascule un courriel et l'enregistre aussitôt, avec sa confirmation", async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    const card = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Notifications' }) })
    const assignment = card.getByRole('switch', {
      name: "Un courriel quand un ticket m'est assigné",
    })
    const mention = card.getByRole('switch', { name: 'Un courriel quand on me mentionne' })
    await expect(assignment).toBeChecked()
    await expect(mention).toBeChecked()

    await mention.click()

    await expect(card.getByRole('status')).toHaveText('Préférence enregistrée.')
    await expect(mention).not.toBeChecked()
    await expect(assignment).toBeChecked()
    expect(api.sent['PATCH /account/notifications']).toEqual([{ emailOnMention: false }])
    expect(api.preferences).toEqual({ emailOnAssignment: true, emailOnMention: false })

    await page.reload()
    await expect(
      page.getByRole('switch', { name: 'Un courriel quand on me mentionne' }),
    ).not.toBeChecked()
  })

  test("s'atteint et se bascule au clavier", async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    const assignment = page.getByRole('switch', {
      name: "Un courriel quand un ticket m'est assigné",
    })
    await assignment.focus()
    await page.keyboard.press('Space')

    await expect(assignment).not.toBeChecked()
    expect(api.preferences.emailOnAssignment).toBe(false)
  })

  test('un refus remet la valeur du serveur et le dit', async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    api.failPreferenceNext = true
    await page.goto(PAGE)

    const mention = page.getByRole('switch', { name: 'Un courriel quand on me mentionne' })
    await mention.click()

    await expect(page.getByRole('alert')).toContainText("n'a pas pu être enregistrée")
    await expect(mention).toBeChecked()
  })
})
