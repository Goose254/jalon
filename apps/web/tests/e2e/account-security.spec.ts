import { mockAccountApi, type AccountApi } from '@tests/e2e/support/accountApi'
import { expect, test } from '@tests/e2e/support/test'

const PAGE: string = '/compte/securite'

test.describe('sécurité du compte, compte à mot de passe', () => {
  test('change le mot de passe', async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    await page.getByRole('button', { name: 'Modifier le mot de passe' }).click()
    await page.getByLabel('Mot de passe actuel').fill('mot-de-passe-actuel')
    await page.getByLabel('Nouveau mot de passe', { exact: true }).fill('printemps-bleu-pale')
    const rules = page.getByRole('group', { name: 'Règles du mot de passe' })
    await expect(rules.getByText('Au moins 12 caractères')).toBeVisible()
    await expect(page.getByRole('meter')).toHaveCount(0)
    await expect(page.getByText(/vos autres sessions seront fermées/)).toBeVisible()
    await page.getByLabel('Confirmer le nouveau mot de passe').fill('printemps-bleu-pale')
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(
      page.getByText(
        'Mot de passe modifié. Vos autres sessions ont été fermées et vos assistants déconnectés.',
      ),
    ).toBeVisible()
    expect(api.sent['POST /account/password']).toEqual([
      { currentPassword: 'mot-de-passe-actuel', newPassword: 'printemps-bleu-pale' },
    ])
    await expect(page.getByRole('row', { name: /Safari, iPhone/ })).toHaveCount(0)
  })

  test("remplace l'application d'authentification", async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    await page.getByRole('button', { name: 'Remplacer' }).click()
    const dialog = page.getByRole('dialog', { name: "Remplacer l'application d'authentification" })
    await dialog.getByLabel('Mot de passe actuel').fill('mot-de-passe-actuel')
    await dialog.getByRole('button', { name: 'Continuer' }).click()

    await expect(dialog.getByRole('img', { name: /Code QR/ })).toBeVisible()
    await expect(dialog.getByText('JBSW Y3DP EHPK 3PXP')).toBeVisible()
    await page.keyboard.type('123456')

    await expect(
      page.getByText(
        "Application d'authentification remplacée. Vos assistants ont été déconnectés.",
      ),
    ).toBeVisible()
    expect(api.sent['POST /account/totp/confirm']).toEqual([
      { currentPassword: 'mot-de-passe-actuel', code: '123456' },
    ])
  })

  test('régénère les codes de récupération', async ({ page }) => {
    await mockAccountApi(page)
    await page.goto(PAGE)

    await page.getByRole('button', { name: 'Régénérer les codes' }).click()
    const dialog = page.getByRole('dialog', { name: 'Régénérer les codes de récupération' })
    await dialog.getByLabel('Mot de passe actuel').fill('mot-de-passe-actuel')
    await dialog.getByRole('button', { name: 'Régénérer' }).click()

    await expect(
      page.getByRole('list', { name: 'Codes de récupération' }).getByRole('listitem'),
    ).toHaveCount(10)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test("renomme une clé d'accès, sans mot de passe", async ({ page }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    await page.getByRole('button', { name: "Renommer la clé d'accès Clé de sécurité" }).click()
    const dialog = page.getByRole('dialog', { name: "Renommer cette clé d'accès" })
    await dialog.getByLabel('Nom de la clé').fill('Clé du bureau')
    await dialog.getByRole('button', { name: 'Renommer' }).click()

    await expect(page.getByText("Clé d'accès renommée.")).toBeVisible()
    await expect(page.getByText('Clé du bureau', { exact: true })).toBeVisible()
    expect(api.sent['PATCH /account/passkeys/k2']).toEqual([{ name: 'Clé du bureau' }])
  })

  test("supprime une clé d'accès", async ({ page }) => {
    await mockAccountApi(page)
    await page.goto(PAGE)

    await page.getByRole('button', { name: "Supprimer la clé d'accès Clé de sécurité" }).click()
    const removal = page.getByRole('alertdialog', { name: "Supprimer cette clé d'accès ?" })
    await removal.getByLabel('Mot de passe actuel').fill('une phrase de passe assez rare 7!')
    await removal.getByRole('button', { name: 'Supprimer' }).click()

    await expect(page.getByText("Clé d'accès supprimée.")).toBeVisible()
    await expect(page.getByText('Clé de sécurité', { exact: true })).toHaveCount(0)
  })

  test('refus du dernier second facteur : le serveur dit 409', async ({ page }) => {
    await mockAccountApi(page, { removePasskeyStatus: 409 })
    await page.goto(PAGE)

    await page.getByRole('button', { name: "Supprimer la clé d'accès Clé de sécurité" }).click()
    const dialog = page.getByRole('alertdialog', { name: "Supprimer cette clé d'accès ?" })
    await dialog.getByLabel('Mot de passe actuel').fill('une phrase de passe assez rare 7!')
    await dialog.getByRole('button', { name: 'Supprimer' }).click()

    await expect(dialog.getByRole('alert')).toHaveText(
      "C'est votre seule seconde vérification : elle ne peut pas être supprimée.",
    )
  })

  test('révoque une session, puis toutes les autres avec les assistants, après confirmation', async ({
    page,
  }) => {
    const api: AccountApi = await mockAccountApi(page)
    await page.goto(PAGE)

    await expect(page.getByText('Session actuelle')).toBeVisible()
    await page.getByRole('button', { name: 'Révoquer la session Safari, iPhone' }).click()
    await expect(page.getByRole('row', { name: /Safari, iPhone/ })).toHaveCount(0)
    expect(api.sessions).toEqual(['r1', 'r3'])

    const revokeAll = page.getByRole('button', {
      name: 'Déconnecter les autres sessions et les assistants',
    })
    await revokeAll.click()
    const dialog = page.getByRole('alertdialog', {
      name: 'Déconnecter les autres sessions et les assistants ?',
    })
    await expect(dialog.getByText(/perdront l'accès aussitôt/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Tout déconnecter' }).click()
    await expect(
      page.getByText('1 autre session a été fermée. 1 assistant a été déconnecté.'),
    ).toBeVisible()
    await expect(revokeAll).toBeDisabled()
    expect(api.assistants).toEqual([])
  })
})

test.describe('sécurité du compte, compte GitLab', () => {
  test('les mêmes cartes que pour un compte à mot de passe, sans carte réduite', async ({
    page,
  }) => {
    await mockAccountApi(page, { signInMethod: 'gitlab', sso: 'linked', providerOnly: true })
    await page.goto(PAGE)

    for (const name of [
      'Mot de passe',
      "Clés d'accès",
      'Codes de récupération',
      'Sessions actives',
    ]) {
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    }
    await expect(page.getByRole('heading', { name: 'Compte protégé par GitLab' })).toHaveCount(0)
  })
})
