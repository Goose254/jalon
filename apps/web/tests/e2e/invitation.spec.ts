import { mockAuthApi, type AuthApi } from '@tests/e2e/support/authApi'
import { expect, test } from '@tests/e2e/support/test'

test.describe('invitation', () => {
  test("de l'ouverture du lien à l'application, avec l'application d'authentification", async ({
    page,
  }) => {
    const api: AuthApi = await mockAuthApi(page, { gitlab: true })
    await page.goto('/invitation/tok')

    await expect(page.getByRole('heading', { name: 'Bienvenue sur Jalon' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continuer avec GitLab' })).toBeFocused()
    await page.getByRole('button', { name: 'Créer un mot de passe' }).click()

    await expect(page.getByLabel('Mot de passe', { exact: true })).toBeFocused()
    await page.getByLabel('Mot de passe', { exact: true }).fill('printemps-bleu-pale')
    await expect(page.getByRole('meter')).toHaveAttribute('aria-valuenow', '3')
    await page.getByLabel('Confirmer le mot de passe').fill('printemps-bleu-pale')
    await page.getByRole('button', { name: 'Continuer' }).click()

    await expect(page.getByRole('heading', { name: 'Seconde vérification' })).toBeVisible()
    await page.getByRole('button', { name: 'Continuer' }).click()

    await expect(page.getByRole('img', { name: /Code QR/ })).toBeVisible()
    await expect(page.getByText('JBSW Y3DP EHPK 3PXP')).toBeVisible()
    await page.keyboard.type('123456')

    await expect(page.getByRole('heading', { name: 'Codes de récupération' })).toBeVisible()
    await expect(
      page.getByRole('list', { name: 'Codes de récupération' }).getByRole('listitem'),
    ).toHaveCount(10)
    const finish = page.getByRole('button', { name: 'Terminer et accéder à Jalon' })
    await expect(finish).toBeDisabled()
    await page.getByRole('checkbox').check()
    await finish.click()

    await expect(page).toHaveURL(/\/projets$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Projets' })).toBeVisible()
    expect(api.sent['POST /invitations/tok/password']).toEqual([
      { password: 'printemps-bleu-pale' },
    ])
    expect(api.sent['POST /enrollment/totp/confirm']).toEqual([{ code: '123456' }])
    expect(api.sent['POST /enrollment/complete']).toEqual([{ acknowledged: true }])
  })

  test('les codes de secours se téléchargent en fichier texte', async ({ page }) => {
    await mockAuthApi(page)
    await page.goto('/invitation/tok')
    await page.getByLabel('Mot de passe', { exact: true }).fill('printemps-bleu-pale')
    await page.getByLabel('Confirmer le mot de passe').fill('printemps-bleu-pale')
    await page.getByRole('button', { name: 'Continuer' }).click()
    await page.getByRole('button', { name: 'Continuer' }).click()
    await page.getByRole('img', { name: /Code QR/ }).waitFor()
    await page.keyboard.type('123456')

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Télécharger' }).click()

    expect((await download).suggestedFilename()).toBe('jalon-codes-de-recuperation.txt')
  })

  test('un lien mort affiche une page neutre', async ({ page }) => {
    await mockAuthApi(page, { invitation: { status: 404 } })
    await page.goto('/invitation/tok')

    await expect(page.getByRole('heading', { name: 'Lien invalide ou expiré' })).toBeVisible()
    await page.getByRole('button', { name: 'Aller à la connexion' }).click()
    await expect(page).toHaveURL(/\/connexion$/)
  })

  test('une réinitialisation ne propose que le mot de passe', async ({ page }) => {
    await mockAuthApi(page, { gitlab: true, invitation: { status: 200, purpose: 'reset' } })
    await page.goto('/invitation/tok')

    await expect(
      page.getByRole('heading', { name: 'Choisissez un nouveau mot de passe' }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continuer avec GitLab' })).toHaveCount(0)
  })
})
