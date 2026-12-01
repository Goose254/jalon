import { type Locator, type Page } from '@playwright/test'

import { installAdminApi } from '@tests/e2e/support/adminApi'
import { expect, test } from '@tests/e2e/support/test'

// Les boutons radio d'un filtre segmenté sont masqués : la personne clique sur le segment.
const segment = (page: Page, name: string | RegExp): Locator =>
  page.locator('label', { hasText: name })

test.describe('administration des utilisateurs', () => {
  test('liste, filtre par statut et recherche', async ({ page }) => {
    const state = await installAdminApi(page)
    await page.goto('/administration/utilisateurs')

    const table = page.getByRole('table', { name: "Utilisateurs de l'instance" })
    await expect(table.getByText('Sam Durand')).toBeVisible()
    await expect(segment(page, /Actifs\s*2/)).toBeVisible()

    await segment(page, /Invités/).click()
    await expect(table.getByText('Noa Invite')).toBeVisible()
    await expect(table.getByText('Sam Durand')).toHaveCount(0)

    await segment(page, /Tous/).click()
    await page.getByRole('searchbox', { name: 'Rechercher un utilisateur' }).fill('max')
    await expect(table.getByText('Max Ancien')).toBeVisible()
    await expect(table.getByText('Sam Durand')).toHaveCount(0)
    expect(state.requests.some((r) => r.url().includes('q=max'))).toBe(true)
  })

  test('invite une personne et affiche le lien à copier', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await installAdminApi(page, { mailSent: false })
    await page.goto('/administration/utilisateurs')

    await page.getByRole('button', { name: 'Inviter' }).click()
    const dialog = page.getByRole('dialog', { name: 'Inviter un utilisateur' })
    await dialog.getByLabel('Adresse e-mail').fill('nouvelle.personne@example.com')
    await dialog.getByRole('button', { name: "Créer l'invitation" }).click()

    await expect(dialog.getByLabel("Lien d'invitation")).toHaveValue(
      'https://app.example.com/invitation/Zx9Qe7',
    )
    await expect(dialog.getByText(/L'e-mail n'a pas pu être envoyé/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Copier' }).click()
    await expect(dialog.getByRole('button', { name: 'Copié' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      'https://app.example.com/invitation/Zx9Qe7',
    )

    await dialog.getByRole('button', { name: 'Fermer' }).click()
    await page.getByRole('button', { name: 'Inviter' }).click()
    await expect(
      page.getByRole('dialog', { name: 'Inviter un utilisateur' }).getByLabel('Adresse e-mail'),
    ).toHaveValue('')
    await expect(page.getByLabel("Lien d'invitation")).toHaveCount(0)
  })

  test('ouvre le détail, révoque une session et rend le focus à la ligne', async ({ page }) => {
    await installAdminApi(page)
    await page.goto('/administration/utilisateurs')

    const row = page.getByRole('row', { name: /Sam Durand/ })
    await row.click()
    const panel = page.getByRole('dialog', { name: "Détail de l'utilisateur" })
    await expect(panel.getByText('Firefox, Windows')).toBeVisible()
    await expect(page.getByRole('table', { name: "Utilisateurs de l'instance" })).toBeVisible()

    await panel.getByRole('button', { name: 'Révoquer la session de Firefox, Windows' }).click()
    await expect(panel.getByText('Firefox, Windows')).toHaveCount(0)
    await expect(panel.getByText('Safari, iPhone')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(row).toBeFocused()
  })

  test('désactive un compte après confirmation, puis montre le refus 409', async ({ page }) => {
    const state = await installAdminApi(page, { conflictOnDeactivate: true })
    await page.goto('/administration/utilisateurs')

    await page.getByRole('row', { name: /Sam Durand/ }).click()
    const panel = page.getByRole('dialog', { name: "Détail de l'utilisateur" })
    await panel.getByRole('button', { name: 'Désactiver le compte' }).click()

    const confirm = page.getByRole('alertdialog', { name: 'Désactiver le compte de Sam Durand ?' })
    await expect(confirm.getByText('Ses données sont conservées.')).toBeVisible()
    await confirm.getByRole('button', { name: 'Désactiver' }).click()
    await expect(confirm.getByRole('alert')).toContainText('Action impossible')

    state.conflictOnDeactivate = false
    await confirm.getByRole('button', { name: 'Désactiver' }).click()
    await expect(confirm).toHaveCount(0)
    await expect(panel.getByRole('button', { name: 'Réactiver le compte' })).toBeVisible()
  })

  test('grise la désactivation de son propre compte avec une explication', async ({ page }) => {
    await installAdminApi(page)
    await page.goto('/administration/utilisateurs')

    await page.getByRole('row', { name: /Ada Admin/ }).click()
    const panel = page.getByRole('dialog', { name: "Détail de l'utilisateur" })
    await expect(panel.getByRole('button', { name: 'Désactiver le compte' })).toBeDisabled()
    await expect(
      panel.getByText('Vous ne pouvez pas désactiver votre propre compte.'),
    ).toBeVisible()
  })

  test("approuve une demande d'accès", async ({ page }) => {
    await installAdminApi(page)
    await page.goto('/administration/utilisateurs')

    await page.getByRole('tab', { name: /Demandes d'accès/ }).click()
    await page.getByRole('button', { name: 'Approuver la demande de Lou Demande' }).click()

    await expect(
      page.getByRole('button', { name: 'Approuver la demande de Lou Demande' }),
    ).toHaveCount(0)
    await expect(page.getByText('Approuvée')).toBeVisible()
    await expect(page.getByRole('table', { name: "Demandes d'accès déjà décidées" })).toBeVisible()
  })
})

test.describe("demande d'accès dont l'adresse a déjà un compte", () => {
  test("annonce le compte, demande confirmation, puis associe l'identité", async ({ page }) => {
    const state = await installAdminApi(page, { requestMatchesAccount: true })
    await page.goto('/administration/utilisateurs')

    await page.getByRole('tab', { name: /Demandes d'accès/ }).click()
    await expect(page.getByText('Cette adresse correspond au compte de Sam Durand')).toBeVisible()
    await page.getByRole('button', { name: 'Approuver la demande de Lou Demande' }).click()

    const dialog = page.getByRole('dialog', { name: 'Associer GitLab à un compte existant ?' })
    await expect(
      dialog.getByText('Cette personne pourra se connecter à ce compte avec GitLab.'),
    ).toBeVisible()
    await dialog.getByRole('button', { name: 'Approuver et associer' }).click()

    await expect(page.getByText('Approuvée')).toBeVisible()
    expect(state.pendingRequest).toBe(false)
  })

  test('annuler la confirmation laisse la demande en attente', async ({ page }) => {
    const state = await installAdminApi(page, { requestMatchesAccount: true })
    await page.goto('/administration/utilisateurs')

    await page.getByRole('tab', { name: /Demandes d'accès/ }).click()
    await page.getByRole('button', { name: 'Approuver la demande de Lou Demande' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click()

    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(state.pendingRequest).toBe(true)
  })
})

test.describe("journal d'audit", () => {
  test('filtre, charge la suite et garde une clé inconnue lisible', async ({ page }) => {
    const state = await installAdminApi(page)
    await page.goto('/administration/journal')

    const table = page.getByRole('table', { name: /Événements du journal d'audit/ })
    await expect(table.getByText('Connexion réussie')).toBeVisible()
    await expect(table.getByText('Système')).toBeVisible()
    await expect(table.getByText('future.unknown_action').first()).toBeVisible()

    await page.getByRole('button', { name: 'Charger plus' }).click()
    await expect(table.getByText('Compte réactivé')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Charger plus' })).toHaveCount(0)

    await segment(page, 'Invitations').click()
    await expect(table.getByText('Invitation envoyée')).toBeVisible()
    await expect(table.getByText('Connexion réussie')).toHaveCount(0)
    expect(state.requests.some((r) => r.url().includes('category=invitation'))).toBe(true)

    await segment(page, '24 h').click()
    await expect
      .poll(() =>
        state.requests.some(
          (r) => r.url().includes('category=invitation') && r.url().includes('from='),
        ),
      )
      .toBe(true)
  })
})
