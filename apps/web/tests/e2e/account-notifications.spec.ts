import { mockAccountApi, type AccountApi } from '@tests/e2e/support/accountApi'
import { expect, test } from '@tests/e2e/support/test'

const PAGE: string = '/compte/notifications'

const kind = (page: import('@playwright/test').Page, name: string) =>
  page.getByRole('group', { name })

test.describe('préférences de notification', () => {
  test("bascule un canal d'un événement et l'enregistre aussitôt, avec sa confirmation", async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    const mention = kind(page, 'On me mentionne dans un commentaire de ticket')
    const byMail = mention.getByRole('switch', { name: 'Par courriel' })
    await expect(byMail).toBeChecked()
    await expect(mention.getByRole('switch', { name: "Dans l'application" })).toBeChecked()

    await byMail.click()

    await expect(page.getByRole('status').getByText('Préférence enregistrée.')).toBeVisible()
    await expect(byMail).not.toBeChecked()
    expect(api.sent['PATCH /account/notifications']).toEqual([
      { kinds: { mentioned: { email: false } } },
    ])
    expect(api.preferences.kinds['mentioned']).toEqual({ inApp: true, email: false })

    await page.reload()
    await expect(
      kind(page, 'On me mentionne dans un commentaire de ticket').getByRole('switch', {
        name: 'Par courriel',
      }),
    ).not.toBeChecked()
  })

  test("liste les cinq événements, avec les réglages d'origine", async ({ page }) => {
    await mockAccountApi(page)
    await page.goto(PAGE)

    const expected: [string, boolean][] = [
      ["Un ticket m'est assigné", true],
      ['On me mentionne dans un commentaire de ticket', true],
      ["Un commentaire est ajouté à un ticket que j'observe", false],
      ["Le statut d'un ticket que j'observe change", false],
      ['On me mentionne dans un commentaire de page', true],
    ]
    for (const [name, email] of expected) {
      const group = kind(page, name)
      await expect(group.getByRole('switch', { name: "Dans l'application" })).toBeChecked()
      expect(await group.getByRole('switch', { name: 'Par courriel' }).isChecked()).toBe(email)
    }
  })

  test('le résumé quotidien se règle, avec son heure et ses garanties', async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    await expect(page.getByText(/à 8 h \(heure de l'instance\)/)).toBeVisible()
    await expect(page.getByText(/jamais notifié de vos propres actions/)).toBeVisible()
    await page
      .getByRole('switch', { name: 'Recevoir un résumé quotidien au lieu de courriels immédiats' })
      .click()

    await expect(page.getByText('Préférence enregistrée.')).toBeVisible()
    expect(api.sent['PATCH /account/notifications']).toEqual([{ digest: true }])
    expect(api.preferences.digest).toBe(true)
  })

  test("s'atteint et se bascule au clavier", async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    const inApp = kind(page, "Un ticket m'est assigné").getByRole('switch', {
      name: "Dans l'application",
    })
    await inApp.focus()
    await page.keyboard.press('Space')

    await expect(inApp).not.toBeChecked()
    expect(api.preferences.kinds['assigned']?.inApp).toBe(false)
  })

  test('un refus remet la valeur du serveur et le dit', async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    api.failPreferenceNext = true
    await page.goto(PAGE)

    const byMail = kind(page, 'On me mentionne dans un commentaire de ticket').getByRole('switch', {
      name: 'Par courriel',
    })
    await byMail.click()

    await expect(page.getByRole('alert')).toContainText("n'a pas pu être enregistrée")
    await expect(byMail).toBeChecked()
  })
})
