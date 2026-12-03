import { mockAccountApi, type AccountApi } from '@tests/e2e/support/accountApi'
import { expect, test } from '@tests/e2e/support/test'

const PAGE: string = '/compte/profil'
const TOKEN: string = 'T'.repeat(43)

test.describe('profil du compte', () => {
  test("montre l'identité, l'adresse et le résumé des méthodes de connexion", async ({ page }) => {
    await mockAccountApi(page)
    await page.goto(PAGE)

    await expect(page.getByLabel('Prénom')).toHaveValue('Camille')
    await expect(page.getByLabel('Nom', { exact: true })).toHaveValue('Laurent')
    await expect(page.getByLabel('Intitulé de poste')).toHaveValue('Cheffe de projet')
    await expect(page.getByText('Affiché comme : Camille Laurent')).toBeVisible()
    const summary = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Récapitulatif', level: 2 }),
    })
    await expect(summary.getByText('2 clés enregistrées')).toBeVisible()
    await expect(summary.getByText(/Membre depuis le 3 mars 2026/)).toBeVisible()
    await expect(summary.getByRole('link', { name: /Gérer/ })).toHaveCount(4)
    await summary.getByRole('link', { name: /Gérer : Mot de passe/ }).click()
    await expect(page).toHaveURL(/\/compte\/securite$/)
  })

  test('enregistre les noms ; le menu de la barre du haut montre aussitôt le nouveau nom', async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    await page.getByLabel('Prénom').fill('Camila')
    await expect(page.getByText('Affiché comme : Camila Laurent')).toBeVisible()
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('Profil enregistré.')).toBeVisible()
    expect(api.sent['PATCH /account/profile']).toEqual([
      { firstName: 'Camila', lastName: 'Laurent', preferredName: '', jobTitle: 'Cheffe de projet' },
    ])
    await expect(page.getByRole('button', { name: /Camila Laurent/ })).toBeVisible()
  })

  test('un nom choisi prend la place de « prénom nom »', async ({ page }) => {
    await mockAccountApi(page)
    await page.goto(PAGE)

    await page.getByLabel('Nom affiché').fill('Cam')
    await expect(page.getByText('Affiché comme : Cam', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByRole('button', { name: /Cam$/ })).toBeVisible()
  })

  test('refuse un prénom vide et un caractère de contrôle bidirectionnel sans appeler le serveur', async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    await page.getByLabel('Prénom').fill('')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Le prénom est obligatoire.')).toBeVisible()

    await page.getByLabel('Prénom').fill('Cam‮ille')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Ce texte contient un caractère non autorisé.')).toBeVisible()
    expect(api.sent['PATCH /account/profile']).toBeUndefined()
  })

  test("l'avatar prend la couleur choisie, enregistrée par son nom, jusque dans la barre du haut", async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    const group = page.getByRole('group', { name: "Couleur de l'avatar" })
    await expect(group.getByRole('radio', { name: 'Bleu' })).toBeChecked()
    await group.getByRole('radio', { name: 'Vert' }).click()

    await expect(page.getByText('Couleur enregistrée.')).toBeVisible()
    expect(api.sent['PATCH /account/profile']).toEqual([{ avatarColor: 'ok' }])
    await expect(page.locator('header [data-avatar-color="ok"]')).toBeVisible()
  })

  test("change l'adresse : mot de passe, message neutre, jamais un mot sur l'existence de l'adresse", async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    await page.getByRole('button', { name: "Modifier l'adresse e-mail" }).click()
    const dialog = page.getByRole('dialog', { name: "Modifier l'adresse e-mail" })
    await dialog.getByLabel('Nouvelle adresse').fill('nouvelle@example.com')
    await dialog.getByLabel('Mot de passe actuel').fill('mot-de-passe-actuel')
    await dialog.getByRole('button', { name: 'Envoyer le lien' }).click()

    await expect(
      dialog.getByText(
        "Si cette adresse est disponible, un courriel de confirmation vient d'y être envoyé.",
        { exact: false },
      ),
    ).toBeVisible()
    expect(api.sent['POST /account/email/change']).toEqual([
      { currentPassword: 'mot-de-passe-actuel', newEmail: 'nouvelle@example.com' },
    ])
    await page.keyboard.press('Escape')
    await expect(page.getByText('camille.laurent@example.com').first()).toBeVisible()
  })

  test("ouvre le lien de confirmation : le jeton quitte la barre d'adresse et l'adresse est confirmée", async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(`${PAGE}#confirmer-courriel=${TOKEN}`)

    await expect(
      page.getByText(
        'Adresse modifiée. Vos autres sessions ont été fermées et vos assistants déconnectés.',
      ),
    ).toBeVisible()
    expect(api.sent['POST /account/email/confirm']).toEqual([{ token: TOKEN }])
    expect(page.url()).not.toContain(TOKEN)
  })

  test('un lien qui ne vaut plus est annoncé sans dire pourquoi', async ({ page }) => {
    await mockAccountApi(page, { confirmEmailStatus: 404 })
    await page.goto(`${PAGE}#confirmer-courriel=${TOKEN}`)

    await expect(
      page.getByText("Ce lien n'est plus valable. Refaites la demande de changement d'adresse."),
    ).toBeVisible()
  })

  test("sans serveur de courrier, le changement n'est pas offert et la page dit qui le fait", async ({
    page,
  }) => {
    await mockAccountApi(page, { emailChange: 'mail_unconfigured' })
    await page.goto(PAGE)

    await expect(page.getByText(/Le courrier n'est pas configuré/)).toBeVisible()
    await expect(page.getByRole('button', { name: "Modifier l'adresse e-mail" })).toHaveCount(0)
  })

  test("avec la connexion unique associée, dit que l'association reste en place", async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page, { sso: 'linked' })
    ;(api.profile['signIn'] as Record<string, unknown>)['provider'] = {
      linked: true,
      username: 'camille',
    }
    await page.goto(PAGE)

    await expect(
      page.getByText(
        'Votre compte est associé à Notre GitLab : cette association reste en place, quelle que soit votre adresse.',
      ),
    ).toBeVisible()
  })
})
