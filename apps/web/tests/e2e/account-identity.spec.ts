import { mockAccountApi, type AccountApi } from '@tests/e2e/support/accountApi'
import { expect, test } from '@tests/e2e/support/test'

const PAGE: string = '/compte/securite'

test.describe('connexion par le fournisseur, compte à mot de passe', () => {
  test("n'affiche aucune carte quand la connexion unique n'est pas offerte", async ({ page }) => {
    await mockAccountApi(page)
    await page.goto(PAGE)

    await expect(page.getByRole('button', { name: 'Modifier le mot de passe' })).toBeVisible()
    await expect(page.getByText('Connexion par Notre GitLab')).toHaveCount(0)
  })

  test('associe le compte : mot de passe, départ chez le fournisseur, retour annoncé', async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page, { sso: 'unlinked' })
    await page.goto(PAGE)

    await page.getByRole('button', { name: 'Associer mon compte' }).click()
    const dialog = page.getByRole('dialog', { name: 'Associer mon compte à Notre GitLab' })
    await dialog.getByLabel('Mot de passe actuel').fill('mot-de-passe-actuel')
    await dialog.getByRole('button', { name: 'Continuer vers Notre GitLab' }).click()

    await expect(
      page.getByText('Votre compte est maintenant associé à Notre GitLab.'),
    ).toBeVisible()
    await expect(page.getByText('@camille')).toBeVisible()
    await expect(page).toHaveURL(/\/compte\/securite$/)
    expect(api.sent['POST /account/identity/link']).toEqual([
      { currentPassword: 'mot-de-passe-actuel' },
    ])
  })

  test('dissocie le compte après confirmation par le mot de passe', async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page, { sso: 'linked' })
    await page.goto(PAGE)

    await expect(page.getByText('@camille')).toBeVisible()
    await page.getByRole('button', { name: 'Dissocier' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Dissocier mon compte de Notre GitLab ?' })
    await dialog.getByLabel('Mot de passe actuel').fill('mot-de-passe-actuel')
    await dialog.getByRole('button', { name: 'Dissocier' }).click()

    await expect(page.getByText("Votre compte n'est plus associé à Notre GitLab.")).toBeVisible()
    await expect(page.getByRole('button', { name: 'Associer mon compte' })).toBeVisible()
    expect(api.sent['DELETE /account/identity']).toEqual([
      { currentPassword: 'mot-de-passe-actuel' },
    ])
  })

  test('refus de dissocier quand il ne resterait aucun moyen de se connecter', async ({ page }) => {
    await mockAccountApi(page, { sso: 'linked', removeIdentityStatus: 409 })
    await page.goto(PAGE)

    await page.getByRole('button', { name: 'Dissocier' }).click()
    const dialog = page.getByRole('alertdialog')
    await dialog.getByLabel('Mot de passe actuel').fill('mot-de-passe-actuel')
    await dialog.getByRole('button', { name: 'Dissocier' }).click()

    await expect(dialog.getByText(/ne laisserait aucun moyen de se connecter/)).toBeVisible()
    await expect(page.getByText('@camille')).toBeVisible()
  })

  test("annonce un retour en échec posé dans l'adresse", async ({ page }) => {
    await mockAccountApi(page, { sso: 'unlinked' })
    await page.goto(`${PAGE}?sso=pris`)

    await expect(page.getByText(/déjà associé à un autre compte Jalon/)).toBeVisible()
    await expect(page).toHaveURL(/\/compte\/securite$/)
  })
})
