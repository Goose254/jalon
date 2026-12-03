import { mockAccountApi, type AccountApi } from '@tests/e2e/support/accountApi'
import { snap } from '@tests/e2e/support/evidence'
import { expect, test } from '@tests/e2e/support/test'

const PAGE: string = '/compte/securite'
const NEW_PASSWORD: string = 'printemps-bleu-pale'

test.describe('sécurité, session ouverte par le fournisseur', () => {
  test('montre toutes les cartes, dit comment se connecter, et définit un mot de passe après confirmation', async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page, {
      signInMethod: 'gitlab',
      sso: 'linked',
      providerOnly: true,
    })
    api.passkeys = []
    await page.goto(PAGE)

    for (const name of [
      'Connexion',
      'Mot de passe',
      "Application d'authentification",
      "Clés d'accès",
      'Codes de récupération',
      'Sessions actives',
    ]) {
      await expect(page.getByRole('heading', { name, level: 2, exact: true })).toBeVisible()
    }
    await expect(page.getByText('Vous pouvez vous connecter avec Notre GitLab')).toBeVisible()
    await expect(page.getByText('Aucun mot de passe défini')).toBeVisible()
    await expect(page.getByText(/s'appuie sur la protection de Notre GitLab/)).toBeVisible()
    await snap(page, 'security-provider-session')

    await page.getByRole('button', { name: 'Confirmer avec Notre GitLab' }).first().click()
    await expect(page).toHaveURL(/\/compte\/securite$/)
    await expect(page.getByText(/Votre identité est confirmée par Notre GitLab/)).toBeVisible()
    await expect(page.getByText(/Identité confirmée jusqu'au/)).toBeVisible()
    await snap(page, 'security-provider-confirmed')

    await page.getByRole('button', { name: 'Définir un mot de passe' }).click()
    await expect(page.getByLabel('Mot de passe actuel')).toHaveCount(0)
    await page.getByLabel('Nouveau mot de passe', { exact: true }).fill(NEW_PASSWORD)
    await page.getByLabel('Confirmer le nouveau mot de passe').fill(NEW_PASSWORD)
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText(/Mot de passe modifié/)).toBeVisible()
    expect(api.sent['POST /account/password']).toEqual([
      { recentAuth: true, newPassword: NEW_PASSWORD },
    ])
    await expect(page.getByText('Vous pouvez vous connecter avec votre mot de passe')).toBeVisible()
  })

  test('une confirmation refusée par le fournisseur est annoncée sans rien changer', async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page, {
      signInMethod: 'gitlab',
      sso: 'linked',
      providerOnly: true,
    })
    await page.goto(`${PAGE}?sso=confirmation-refusee`)

    await expect(page.getByText(/La confirmation de votre identité n'a pas abouti/)).toBeVisible()
    await expect(page).toHaveURL(/\/compte\/securite$/)
    expect(api.recentAuthUntil).toBeNull()
  })

  test('tient sur un téléphone, sans défilement horizontal', async ({ page }) => {
    await mockAccountApi(page, { signInMethod: 'gitlab', sso: 'linked', providerOnly: true })
    await page.setViewportSize({ width: 375, height: 720 })
    await page.goto(PAGE)

    await expect(
      page.getByRole('heading', { name: 'Connexion', level: 2, exact: true }),
    ).toBeVisible()
    const overflow: boolean = await page.evaluate(
      (): boolean => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflow).toBe(false)
  })
})
